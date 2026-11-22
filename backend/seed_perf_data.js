const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const DB_PATH = path.resolve(__dirname, "database.sqlite");
const CSV_PATH = path.resolve(__dirname, "..", "test-design", "jmeter_perf_data_120.csv");
const ORDERS_PER_USER = 20;

/**
 * Parse a single RFC 4180 CSV line (handles quoted fields containing commas).
 */
function parseCsvLine(line) {
  const fields = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        fields.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Read and parse jmeter_perf_data_120.csv into an array of row objects.
 */
function loadCsvData(csvPath) {
  if (!fs.existsSync(csvPath)) {
    throw new Error(`Không tìm thấy file CSV tại: ${csvPath}`);
  }

  const raw = fs.readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error("File CSV không có dữ liệu.");
  }

  const headers = parseCsvLine(lines[0]);
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    const record = {};
    headers.forEach((h, idx) => {
      record[h] = values[idx] !== undefined ? values[idx] : "";
    });
    rows.push({
      user_id: parseInt(record.user_id, 10),
      full_name: record.full_name,
      email: record.email,
      password: record.password,
      initial_status: record.initial_status || "pending",
      total_amount: parseInt(record.total_amount, 10) || 300000,
      shipping_address: record.shipping_address || "123 Le Loi, Q1, TP.HCM",
    });
  }

  return rows;
}

// Promisified SQLite helpers
function openDb(dbPath) {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, (err) => {
      if (err) reject(err);
      else resolve(db);
    });
  });
}

function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function closeDb(db) {
  return new Promise((resolve, reject) => {
    db.close((err) => (err ? reject(err) : resolve()));
  });
}

async function seedPerfData() {
  const startTime = Date.now();
  const rows = loadCsvData(CSV_PATH);
  console.log(`Đã đọc ${rows.length} tài khoản từ ${path.basename(CSV_PATH)}.`);

  const db = await openDb(DB_PATH);

  try {
    // Ensure required tables exist (in case database.sqlite is empty)
    const usersTable = await get(
      db,
      "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
    );
    const ordersTable = await get(
      db,
      "SELECT name FROM sqlite_master WHERE type='table' AND name='orders'"
    );
    if (!usersTable || !ordersTable) {
      throw new Error(
        "Thiếu bảng users hoặc orders trong database.sqlite. Hãy khởi chạy backend/server.js trước để khởi tạo schema."
      );
    }

    await run(db, "BEGIN TRANSACTION");

    let insertedUsers = 0;
    let updatedUsers = 0;
    let totalOrdersInserted = 0;

    // Step 1: Delete old orders of perf users (so re-running resets pending orders cleanly)
    const emails = rows.map((r) => r.email);
    const placeholders = emails.map(() => "?").join(",");
    const deletedOrders = await run(
      db,
      `DELETE FROM orders WHERE user_id IN (SELECT id FROM users WHERE email IN (${placeholders}))`,
      emails
    );

    // Step 2: Upsert each perf user safely without touching default/other accounts
    const insertOrderStmt = db.prepare(
      "INSERT INTO orders (user_id, total_amount, status, shipping_address) VALUES (?, ?, ?, ?)"
    );

    const runStmt = (stmt, params) =>
      new Promise((resolve, reject) => {
        stmt.run(params, function (err) {
          if (err) reject(err);
          else resolve(this.lastID);
        });
      });

    for (const row of rows) {
      const existingByEmail = await get(
        db,
        "SELECT id FROM users WHERE email = ?",
        [row.email]
      );

      let actualUserId;

      if (existingByEmail) {
        actualUserId = existingByEmail.id;
        await run(
          db,
          `UPDATE users
           SET name = ?, password = ?, role = 'user', login_attempts = 0, locked_until = NULL, shipping_address = ?
           WHERE id = ?`,
          [row.full_name, row.password, row.shipping_address, actualUserId]
        );
        updatedUsers++;
      } else {
        // Prefer csv.user_id if free; otherwise let AUTOINCREMENT assign a safe ID
        const idConflict = !Number.isNaN(row.user_id)
          ? await get(db, "SELECT id FROM users WHERE id = ?", [row.user_id])
          : { id: -1 };

        if (!idConflict) {
          await run(
            db,
            `INSERT INTO users (id, name, email, password, role, login_attempts, locked_until, shipping_address)
             VALUES (?, ?, ?, ?, 'user', 0, NULL, ?)`,
            [row.user_id, row.full_name, row.email, row.password, row.shipping_address]
          );
          actualUserId = row.user_id;
        } else {
          const res = await run(
            db,
            `INSERT INTO users (name, email, password, role, login_attempts, locked_until, shipping_address)
             VALUES (?, ?, ?, ?, 'user', 0, NULL, ?)`,
            [row.full_name, row.email, row.password, row.shipping_address]
          );
          actualUserId = res.lastID;
        }
        insertedUsers++;
      }

      // Step 3: Insert 20 pending orders for this user
      for (let k = 0; k < ORDERS_PER_USER; k++) {
        await runStmt(insertOrderStmt, [
          actualUserId,
          row.total_amount,
          "pending",
          row.shipping_address,
        ]);
        totalOrdersInserted++;
      }
    }

    await new Promise((resolve, reject) => {
      insertOrderStmt.finalize((err) => (err ? reject(err) : resolve()));
    });

    await run(db, "COMMIT");

    // Verification summary
    const totalUsersCount = await get(db, "SELECT COUNT(*) as count FROM users");
    const totalPendingOrders = await get(
      db,
      "SELECT COUNT(*) as count FROM orders WHERE status = 'pending'"
    );
    const defaultUsers = await get(
      db,
      "SELECT COUNT(*) as count FROM users WHERE email IN ('admin@eshop.com', 'test@eshop.com')"
    );

    const elapsed = Date.now() - startTime;
    console.log("==========================================");
    console.log("Nạp dữ liệu kiểm thử hiệu năng thành công!");
    console.log(`- Tài khoản thêm mới     : ${insertedUsers}`);
    console.log(`- Tài khoản cập nhật lại : ${updatedUsers}`);
    console.log(`- Đơn hàng cũ đã dọn     : ${deletedOrders.changes}`);
    console.log(`- Đơn pending tạo mới    : ${totalOrdersInserted} (${rows.length} users x ${ORDERS_PER_USER} đơn)`);
    console.log(`- Tài khoản mặc định     : ${defaultUsers.count} (được giữ nguyên)`);
    console.log(`- Tổng users trong DB    : ${totalUsersCount.count}`);
    console.log(`- Tổng đơn pending DB    : ${totalPendingOrders.count}`);
    console.log(`- Thời gian thực thi     : ${elapsed} ms`);
    console.log("==========================================");
  } catch (err) {
    try {
      await run(db, "ROLLBACK");
    } catch (_) {
      // Ignore rollback error if transaction hasn't started
    }
    console.error("Lỗi khi nạp dữ liệu:", err.message);
    process.exitCode = 1;
  } finally {
    await closeDb(db);
  }
}

seedPerfData();
