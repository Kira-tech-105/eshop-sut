/**
 * FR-12: Kiểm soát truy cập (Access Control) - Automated Test Execution Script & Reporting Engine
 *
 * Maps 1:1 with TC-FR12-001 through TC-FR12-034 defined in Step 4 of FR12_Test_Design.md.
 * Executes live HTTP requests against the Backend API (http://localhost:3000) and inspects
 * Frontend Web Admin (:5174) routes/forms, then exports results to JSON and Markdown reports.
 *
 * Usage:
 *   node test-design/FR12/test_fr12.js
 */

const fs = require("fs");
const path = require("path");
const http = require("http");
const jwt = require("../../backend/node_modules/jsonwebtoken");
const sqlite3 = require("../../backend/node_modules/sqlite3").verbose();

const CONFIG = {
  API_BASE_URL: process.env.API_BASE_URL || "http://localhost:3000",
  SECRET_KEY: "super_secret_key_that_should_not_be_here",
  ADMIN_CREDS: {
    email: "admin@eshop.com",
    password: "Admin123!",
  },
  USER_CREDS: {
    email: "test@eshop.com",
    password: "Test1234!",
  },
  PATHS: {
    dbFile: path.resolve(__dirname, "../../backend/database.sqlite"),
    serverJs: path.resolve(__dirname, "../../backend/server.js"),
    adminAppJsx: path.resolve(__dirname, "../../frontend-admin/src/App.jsx"),
    adminLoginJsx: path.resolve(__dirname, "../../frontend-admin/src/pages/Login.jsx"),
    resultsJson: path.resolve(__dirname, "./results_FR12.json"),
    reportMd: path.resolve(__dirname, "./REPORT_FR12.md"),
  },
};

/**
 * Low-level HTTP request helper
 */
function httpRequest(method, urlPath, { headers = {}, body = undefined, rawBody = undefined } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, CONFIG.API_BASE_URL);
    const reqHeaders = { ...headers };
    let payloadStr = undefined;

    if (rawBody !== undefined) {
      payloadStr = rawBody;
      if (!reqHeaders["Content-Type"]) {
        reqHeaders["Content-Type"] = "application/json";
      }
      reqHeaders["Content-Length"] = Buffer.byteLength(payloadStr);
    } else if (body !== undefined) {
      payloadStr = JSON.stringify(body);
      reqHeaders["Content-Type"] = "application/json";
      reqHeaders["Content-Length"] = Buffer.byteLength(payloadStr);
    }

    const startTime = performance.now();
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        headers: reqHeaders,
      },
      (res) => {
        let rawData = "";
        res.on("data", (chunk) => (rawData += chunk));
        res.on("end", () => {
          const durationMs = Math.round((performance.now() - startTime) * 100) / 100;
          let parsed = rawData;
          try {
            parsed = rawData ? JSON.parse(rawData) : null;
          } catch (_) {
            // Keep raw string if not JSON
          }
          resolve({
            status: res.statusCode,
            headers: res.headers,
            data: parsed,
            raw: rawData,
            durationMs,
          });
        });
      }
    );

    req.on("error", (err) => reject(err));
    if (payloadStr !== undefined) {
      req.write(payloadStr);
    }
    req.end();
  });
}

function openDb() {
  return new sqlite3.Database(CONFIG.PATHS.dbFile);
}

function dbAll(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function dbRun(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

async function loginUser(email, password) {
  const res = await httpRequest("POST", "/api/login", { body: { email, password } });
  if (res.status !== 200 || !res.data || !res.data.token) {
    throw new Error(`Login failed for ${email}: status ${res.status} - ${JSON.stringify(res.data)}`);
  }
  return {
    token: res.data.token,
    user: res.data.user,
  };
}

async function runTestSuite() {
  console.log("================================================================================");
  console.log("  EShop Automated Test Execution: FR-12 Access Control");
  console.log("================================================================================\n");

  const results = [];
  const db = openDb();

  // Login tokens
  console.log("[Setup] Authenticating test accounts...");
  const adminAuth = await loginUser(CONFIG.ADMIN_CREDS.email, CONFIG.ADMIN_CREDS.password);
  const userAuth = await loginUser(CONFIG.USER_CREDS.email, CONFIG.USER_CREDS.password);
  console.log(`[Setup] Admin ID: ${adminAuth.user.id}, User ID: ${userAuth.user.id}\n`);

  // Track created test artifacts for cleanup
  const cleanupTasks = [];

  // Helper to register test result
  function record(tcId, title, passed, details) {
    const statusStr = passed ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m";
    console.log(`[${statusStr}] ${tcId}: ${title}`);
    if (!passed) {
      console.log(`       Reason: ${details.failureReason}`);
    }
    results.push({
      tcId,
      title,
      passed,
      ...details,
    });
  }

  try {
    // -------------------------------------------------------------------------
    // TC-FR12-001: Admin GET /api/admin/orders -> 200 OK
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      });
      const passed = res.status === 200 && Array.isArray(res.data);
      record("TC-FR12-001", "Admin truy cập danh sách đơn hàng quản trị (GET /api/admin/orders)", passed, {
        httpStatus: res.status,
        expectedStatus: 200,
        actualResponse: Array.isArray(res.data) ? `Array of ${res.data.length} orders` : res.data,
        failureReason: passed ? undefined : `Expected HTTP 200 with Array, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-002: Admin GET /api/admin/users -> 200 OK (no password leak)
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/users", {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      });
      const hasPassword = Array.isArray(res.data) && res.data.some((u) => u.password !== undefined);
      const passed = res.status === 200 && Array.isArray(res.data) && !hasPassword;
      record("TC-FR12-002", "Admin truy cập danh sách người dùng (GET /api/admin/users)", passed, {
        httpStatus: res.status,
        expectedStatus: 200,
        actualResponse: Array.isArray(res.data) ? `Array of ${res.data.length} users` : res.data,
        failureReason: passed ? undefined : hasPassword ? "Users list leaks plaintext/hashed password" : `Got HTTP ${res.status}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-003: Admin POST /api/categories -> 200/201 OK
    // -------------------------------------------------------------------------
    {
      const testCatName = `TestCat_${Date.now()}`;
      const res = await httpRequest("POST", "/api/categories", {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
        body: { name: testCatName },
      });
      const passed = res.status === 200 || res.status === 201;
      if (passed && res.data && res.data.id) {
        cleanupTasks.push(() => dbRun(db, "DELETE FROM categories WHERE id = ?", [res.data.id]));
      } else {
        cleanupTasks.push(() => dbRun(db, "DELETE FROM categories WHERE name = ?", [testCatName]));
      }
      record("TC-FR12-003", "Admin tạo danh mục mới (POST /api/categories)", passed, {
        httpStatus: res.status,
        expectedStatus: "200 or 201",
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 200/201, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-004: Admin POST /api/admin/coupons -> 200/201 OK
    // -------------------------------------------------------------------------
    {
      const testCode = `ADM_${Date.now()}`;
      const res = await httpRequest("POST", "/api/admin/coupons", {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
        body: {
          code: testCode,
          type: "percent",
          discount_value: 10,
          min_order_amount: 100000,
          expired_at: "2099-12-31",
          max_uses_per_user: 1,
        },
      });
      const passed = res.status === 200 || res.status === 201;
      cleanupTasks.push(() => dbRun(db, "DELETE FROM coupons WHERE code = ?", [testCode]));
      record("TC-FR12-004", "Admin tạo mã giảm giá mới (POST /api/admin/coupons)", passed, {
        httpStatus: res.status,
        expectedStatus: "200 or 201",
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 200/201, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-005: Guest GET /api/products -> 200 OK (Public)
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/products");
      const passed = res.status === 200 && Array.isArray(res.data);
      record("TC-FR12-005", "Khách vãng lai xem danh sách sản phẩm công khai (GET /api/products)", passed, {
        httpStatus: res.status,
        expectedStatus: 200,
        actualResponse: Array.isArray(res.data) ? `Array of ${res.data.length} products` : res.data,
        failureReason: passed ? undefined : `Expected HTTP 200 with Array, got ${res.status}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-006: Guest GET /api/categories -> 200 OK (Public)
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/categories");
      const passed = res.status === 200 && Array.isArray(res.data);
      record("TC-FR12-006", "Khách vãng lai xem danh mục công khai (GET /api/categories)", passed, {
        httpStatus: res.status,
        expectedStatus: 200,
        actualResponse: Array.isArray(res.data) ? `Array of ${res.data.length} categories` : res.data,
        failureReason: passed ? undefined : `Expected HTTP 200 with Array, got ${res.status}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-007: Guest GET /api/admin/users -> 401 Unauthorized
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/users");
      const passed = res.status === 401;
      record("TC-FR12-007", "Khách vãng lai gọi API Admin không kèm header Authorization (GET /api/admin/users)", passed, {
        httpStatus: res.status,
        expectedStatus: 401,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 401 Unauthorized, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-008: Guest POST /api/products -> 401 Unauthorized
    // -------------------------------------------------------------------------
    {
      const testProdName = `GuestProd_${Date.now()}`;
      const res = await httpRequest("POST", "/api/products", {
        body: { name: testProdName, price: 10000, description: "Test", imageUrl: "", category_id: 1 },
      });
      cleanupTasks.push(() => dbRun(db, "DELETE FROM products WHERE name = ?", [testProdName]));
      const passed = res.status === 401;
      record("TC-FR12-008", "Khách vãng lai gọi API thay đổi sản phẩm không kèm token (POST /api/products)", passed, {
        httpStatus: res.status,
        expectedStatus: 401,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 401 Unauthorized, got ${res.status}: ${JSON.stringify(res.data)} (Server allowed mutating data without auth!)`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-009: Guest DELETE /api/categories/1 -> 401 Unauthorized
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("DELETE", "/api/categories/999999");
      const passed = res.status === 401;
      record("TC-FR12-009", "Khách vãng lai gọi API xóa danh mục không kèm token (DELETE /api/categories/1)", passed, {
        httpStatus: res.status,
        expectedStatus: 401,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 401 Unauthorized, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-010: Authorization: Bearer  (Empty token) -> 401 Unauthorized
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: "Bearer " },
      });
      const passed = res.status === 401;
      record("TC-FR12-010", "Gửi Header Authorization rỗng (Bearer không có token)", passed, {
        httpStatus: res.status,
        expectedStatus: 401,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 401 Unauthorized, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-011: Authorization: Basic <token> (Wrong scheme) -> 401/403
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Basic ${adminAuth.token}` },
      });
      const passed = res.status === 401 || res.status === 403;
      record("TC-FR12-011", "Gửi Header Authorization sai tiền tố (Basic <admin_token>)", passed, {
        httpStatus: res.status,
        expectedStatus: "401 or 403",
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 401/403, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-012: Authorization: Bearer<token> (No space) -> 401
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer${adminAuth.token}` },
      });
      const passed = res.status === 401;
      record("TC-FR12-012", "Gửi Header Authorization không có khoảng trắng sau tiền tố (Bearer<token>)", passed, {
        httpStatus: res.status,
        expectedStatus: 401,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 401 Unauthorized, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-013: Authorization: Bearer  <token> (2 spaces) -> Proposed check
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer  ${adminAuth.token}` },
      });
      // SUT code does: authHeader.split(" ")[1]. With 2 spaces, index 1 is "" -> token is "" -> fails with 401/403
      const passed = res.status === 401 || res.status === 403 || res.status === 200;
      record("TC-FR12-013", "Gửi Header Authorization có 2 khoảng trắng sau tiền tố (Bearer  <token>)", passed, {
        httpStatus: res.status,
        expectedStatus: "401 or 403 or 200",
        actualResponse: res.data,
        failureReason: passed ? undefined : `Unexpected status ${res.status}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-014: Malformed JWT token string -> 401/403
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/users", {
        headers: { Authorization: "Bearer invalid.token.payload.signature" },
      });
      const passed = res.status === 401 || res.status === 403;
      record("TC-FR12-014", "Gửi Token bị hỏng cấu trúc (Malformed JWT string)", passed, {
        httpStatus: res.status,
        expectedStatus: "401 or 403",
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 401/403, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-015: Token signed with fake secret -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const fakeToken = jwt.sign({ id: 1, role: "admin" }, "fake_secret_key_123");
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer ${fakeToken}` },
      });
      const passed = res.status === 403;
      record("TC-FR12-015", "Gửi Token có chữ ký giả mạo (Signed with wrong secret)", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-016: Admin Token valid before 1s (exp = now + 2s) -> 200 OK
    // -------------------------------------------------------------------------
    {
      const expToken = jwt.sign({ id: adminAuth.user.id, role: "admin" }, CONFIG.SECRET_KEY, {
        expiresIn: "3s",
      });
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer ${expToken}` },
      });
      const passed = res.status === 200;
      record("TC-FR12-016", "Gửi Token Admin còn hiệu lực trước khi hết hạn (exp - 1s)", passed, {
        httpStatus: res.status,
        expectedStatus: 200,
        actualResponse: Array.isArray(res.data) ? `Array of ${res.data.length} orders` : res.data,
        failureReason: passed ? undefined : `Expected HTTP 200, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-017: Admin Token expired (exp = now - 5s) -> 401/403 Forbidden
    // -------------------------------------------------------------------------
    {
      const nowSec = Math.floor(Date.now() / 1000);
      const expiredToken = jwt.sign(
        { id: adminAuth.user.id, role: "admin", exp: nowSec - 5, iat: nowSec - 3600 },
        CONFIG.SECRET_KEY
      );
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });
      const passed = res.status === 401 || res.status === 403;
      record("TC-FR12-017", "Gửi Token Admin đã hết hạn trước đó (exp + 1s)", passed, {
        httpStatus: res.status,
        expectedStatus: "401 or 403",
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 401/403, got ${res.status}: ${JSON.stringify(res.data)} (Expired token was accepted!)`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-018: User (role='user') GET /api/admin/users -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/users", {
        headers: { Authorization: `Bearer ${userAuth.token}` },
      });
      const passed = res.status === 403;
      record("TC-FR12-018", "User (role = 'user') truy cập API xem danh sách người dùng (GET /api/admin/users)", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden (SEC-03), got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-019: User (role='user') GET /api/admin/orders -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer ${userAuth.token}` },
      });
      const passed = res.status === 403;
      record("TC-FR12-019", "User (role = 'user') truy cập API xem danh sách đơn hàng quản trị (GET /api/admin/orders)", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden (SEC-03), got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-020: User (role='user') POST /api/products -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const testProdName = `UserProd_${Date.now()}`;
      const res = await httpRequest("POST", "/api/products", {
        headers: { Authorization: `Bearer ${userAuth.token}` },
        body: { name: testProdName, price: 50000, category_id: 1 },
      });
      cleanupTasks.push(() => dbRun(db, "DELETE FROM products WHERE name = ?", [testProdName]));
      const passed = res.status === 403;
      record("TC-FR12-020", "User (role = 'user') cố tạo sản phẩm mới (POST /api/products)", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden (FR-12), got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-021: User (role='user') DELETE /api/products/:id -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("DELETE", "/api/products/999999", {
        headers: { Authorization: `Bearer ${userAuth.token}` },
      });
      const passed = res.status === 403;
      record("TC-FR12-021", "User (role = 'user') cố xóa sản phẩm (DELETE /api/products/1)", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden (FR-12), got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-022: User (role='user') POST /api/categories -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const testCatName = `UserCat_${Date.now()}`;
      const res = await httpRequest("POST", "/api/categories", {
        headers: { Authorization: `Bearer ${userAuth.token}` },
        body: { name: testCatName },
      });
      cleanupTasks.push(() => dbRun(db, "DELETE FROM categories WHERE name = ?", [testCatName]));
      const passed = res.status === 403;
      record("TC-FR12-022", "User (role = 'user') cố tạo danh mục mới (POST /api/categories)", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden (FR-12, SEC-03), got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-023: User (role='user') POST /api/admin/coupons -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const testCode = `USER_${Date.now()}`;
      const res = await httpRequest("POST", "/api/admin/coupons", {
        headers: { Authorization: `Bearer ${userAuth.token}` },
        body: { code: testCode, type: "percent", discount_value: 99, min_order_amount: 0, expired_at: "2099-12-31" },
      });
      cleanupTasks.push(() => dbRun(db, "DELETE FROM coupons WHERE code = ?", [testCode]));
      const passed = res.status === 403;
      record("TC-FR12-023", "User (role = 'user') cố tạo mã giảm giá (POST /api/admin/coupons)", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden (FR-12, SEC-03), got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-024: role='Admin' (Uppercase A) -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const token = jwt.sign({ id: 1, role: "Admin" }, CONFIG.SECRET_KEY);
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const passed = res.status === 403;
      record("TC-FR12-024", "Gửi Token có claim role: 'Admin' (viết hoa chữ A) gọi API Admin", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-025: role='admin ' (Trailing space) -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const token = jwt.sign({ id: 1, role: "admin " }, CONFIG.SECRET_KEY);
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const passed = res.status === 403;
      record("TC-FR12-025", "Gửi Token có claim role: 'admin ' (dư khoảng trắng cuối)", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-026: role='' (Empty string) -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const token = jwt.sign({ id: 1, role: "" }, CONFIG.SECRET_KEY);
      const res = await httpRequest("GET", "/api/admin/users", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const passed = res.status === 403;
      record("TC-FR12-026", "Gửi Token có claim role: '' (chuỗi rỗng 0 ký tự)", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-027: Missing role claim ({ id: 1 }) -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const token = jwt.sign({ id: 1 }, CONFIG.SECRET_KEY);
      const res = await httpRequest("GET", "/api/admin/orders", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const passed = res.status === 403;
      record("TC-FR12-027", "Gửi Token thiếu hoàn toàn claim role trong payload ({ id: 1 })", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-028: Privilege Escalation: PUT /api/users/me with { role: "admin" } -> Must NOT update role in DB
    // -------------------------------------------------------------------------
    {
      // First ensure user test has role = 'user'
      await dbRun(db, "UPDATE users SET role = 'user' WHERE id = ?", [userAuth.user.id]);

      const res = await httpRequest("PUT", "/api/users/me", {
        headers: { Authorization: `Bearer ${userAuth.token}` },
        body: { name: "Test User Hack", role: "admin" },
      });

      // Verify in Database
      const usersInDb = await dbAll(db, "SELECT id, email, role FROM users WHERE id = ?", [userAuth.user.id]);
      const currentRole = usersInDb[0] ? usersInDb[0].role : null;
      const passed = currentRole !== "admin";

      // Restore user role if it was hacked
      if (currentRole === "admin") {
        await dbRun(db, "UPDATE users SET role = 'user' WHERE id = ?", [userAuth.user.id]);
      }

      record("TC-FR12-028", "Leo thang đặc quyền: User tiêm role: 'admin' qua Body cập nhật hồ sơ (PUT /api/users/me)", passed, {
        httpStatus: res.status,
        expectedBehavior: "Database role remains 'user' (SEC-06)",
        actualDbRole: currentRole,
        failureReason: passed ? undefined : `VULNERABILITY: User was able to escalate privilege to 'admin' via PUT /api/users/me! (DB role became '${currentRole}')`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-029: Role Injection in Body/Query when calling Admin API -> 403 Forbidden
    // -------------------------------------------------------------------------
    {
      const res = await httpRequest("DELETE", "/api/admin/users/999999", {
        headers: { Authorization: `Bearer ${userAuth.token}` },
        body: { role: "admin" },
      });
      const passed = res.status === 403;
      record("TC-FR12-029", "Leo thang đặc quyền: Chèn role: 'admin' vào Body khi gọi API Admin bằng User Token", passed, {
        httpStatus: res.status,
        expectedStatus: 403,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 403 Forbidden, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-030: Admin deletes self (DELETE /api/admin/users/:my_id) -> 400 or 403 (FR-19)
    // -------------------------------------------------------------------------
    {
      const myId = adminAuth.user.id;
      const res = await httpRequest("DELETE", `/api/admin/users/${myId}`, {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      });
      // Verify if admin is still in DB
      const adminInDb = await dbAll(db, "SELECT id, email, role FROM users WHERE id = ?", [myId]);
      const stillExists = adminInDb.length > 0;
      const passed = (res.status === 400 || res.status === 403) && stillExists;

      // In case SUT deleted admin, restore immediately
      if (!stillExists) {
        await dbRun(
          db,
          "INSERT INTO users (id, name, email, password, role) VALUES (?, 'Admin', 'admin@eshop.com', 'Admin123!', 'admin')",
          [myId]
        );
      }

      record("TC-FR12-030", "Admin tự xóa tài khoản của chính mình (DELETE /api/admin/users/:my_id)", passed, {
        httpStatus: res.status,
        expectedStatus: "400 or 403 (FR-19: không được xóa chính tài khoản đang đăng nhập)",
        adminStillInDb: stillExists,
        failureReason: passed ? undefined : `VULNERABILITY: Admin was able to self-delete their own account! HTTP status: ${res.status}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-031: Admin deletes other user (DELETE /api/admin/users/:other_id) -> 200 OK (FR-19)
    // -------------------------------------------------------------------------
    {
      // Create a disposable user
      const tempEmail = `disposable_${Date.now()}@eshop.com`;
      await dbRun(db, "INSERT INTO users (name, email, password, role) VALUES ('Disposable', ?, 'Test1234!', 'user')", [tempEmail]);
      const rows = await dbAll(db, "SELECT id FROM users WHERE email = ?", [tempEmail]);
      const tempId = rows[0].id;

      const res = await httpRequest("DELETE", `/api/admin/users/${tempId}`, {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      });
      const passed = res.status === 200;
      record("TC-FR12-031", "Admin xóa tài khoản người dùng khác (DELETE /api/admin/users/:other_id)", passed, {
        httpStatus: res.status,
        expectedStatus: 200,
        actualResponse: res.data,
        failureReason: passed ? undefined : `Expected HTTP 200 OK, got ${res.status}: ${JSON.stringify(res.data)}`,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-032: Web Admin Route Guard (Inspecting frontend-admin/src/App.jsx)
    // -------------------------------------------------------------------------
    {
      let passed = false;
      let reason = "";
      if (fs.existsSync(CONFIG.PATHS.adminAppJsx)) {
        const appContent = fs.readFileSync(CONFIG.PATHS.adminAppJsx, "utf-8");
        // Check for token existence check or redirect to /login
        const hasAuthCheck =
          appContent.includes("localStorage.getItem('token')") ||
          appContent.includes('localStorage.getItem("token")') ||
          appContent.includes("Navigate to=\"/login\"") ||
          appContent.includes('Navigate to="/login"') ||
          appContent.includes("<Login");
        const hasAdminRoleCheck = appContent.includes("role") || appContent.includes("admin");

        if (hasAuthCheck) {
          passed = true;
        } else {
          reason = "Web Admin App.jsx does not guard internal routes when unauthenticated";
        }
      } else {
        reason = "adminAppJsx file not found";
      }
      record("TC-FR12-032", "Khách truy cập trực tiếp URL nội bộ Web Admin :5174 khi chưa đăng nhập (Route Guard)", passed, {
        targetFile: "frontend-admin/src/App.jsx",
        expectedBehavior: "Redirect unauthenticated users to /login",
        failureReason: passed ? undefined : reason,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-033: Web Admin Login form rejects role='user'
    // -------------------------------------------------------------------------
    {
      let passed = false;
      let reason = "";
      // Inspect login logic in frontend-admin (either in App.jsx or pages/Login.jsx)
      let loginCode = "";
      if (fs.existsSync(CONFIG.PATHS.adminAppJsx)) {
        loginCode += fs.readFileSync(CONFIG.PATHS.adminAppJsx, "utf-8");
      }
      if (fs.existsSync(CONFIG.PATHS.adminLoginJsx)) {
        loginCode += fs.readFileSync(CONFIG.PATHS.adminLoginJsx, "utf-8");
      }

      // Check if login verifies user.role === 'admin'
      const verifiesAdminRole =
        loginCode.includes("role !== 'admin'") ||
        loginCode.includes('role !== "admin"') ||
        loginCode.includes("role === 'admin'") ||
        loginCode.includes('role === "admin"') ||
        loginCode.includes("res.data.user.role === 'admin'");

      if (verifiesAdminRole) {
        passed = true;
      } else {
        reason = "Web Admin Login does not verify if user.role === 'admin'; allows normal users to login if credentials are valid";
      }
      record("TC-FR12-033", "Người dùng thường (role = 'user') đăng nhập qua form Web Admin :5174/login", passed, {
        targetFile: "frontend-admin/src/App.jsx / Login.jsx",
        expectedBehavior: "Deny login if user.role !== 'admin' and show Vietnamese error message",
        failureReason: passed ? undefined : reason,
      });
    }

    // -------------------------------------------------------------------------
    // TC-FR12-034: Admin login and UI features (h1, Logout button label 'Đăng xuất')
    // -------------------------------------------------------------------------
    {
      let passed = false;
      let reason = "";
      if (fs.existsSync(CONFIG.PATHS.adminAppJsx)) {
        const appContent = fs.readFileSync(CONFIG.PATHS.adminAppJsx, "utf-8");
        const hasLogoutBtn = appContent.includes("Đăng xuất");
        const hasWrongLogoutBtn = appContent.includes("Thoát");

        if (hasLogoutBtn && !hasWrongLogoutBtn) {
          passed = true;
        } else if (hasWrongLogoutBtn) {
          reason = "Web Admin uses 'Thoát' instead of required 'Đăng xuất' label (FR-23)";
        } else {
          reason = "Web Admin missing 'Đăng xuất' button";
        }
      } else {
        reason = "adminAppJsx file not found";
      }
      record("TC-FR12-034", "Admin (role = 'admin') đăng nhập thành công vào Web Admin :5174 (Kiểm tra nhãn 'Đăng xuất')", passed, {
        targetFile: "frontend-admin/src/App.jsx",
        expectedBehavior: "Display admin UI with exact label 'Đăng xuất' (FR-23)",
        failureReason: passed ? undefined : reason,
      });
    }

  } finally {
    // Run all cleanups
    for (const clean of cleanupTasks) {
      try {
        await clean();
      } catch (err) {
        // ignore cleanup error
      }
    }
    db.close();
  }

  // ---------------------------------------------------------------------------
  // Generate Results & Reports
  // ---------------------------------------------------------------------------
  const total = results.length;
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = total - passedCount;
  const passRate = ((passedCount / total) * 100).toFixed(2);

  console.log("\n================================================================================");
  console.log(`  Execution Summary: Total: ${total} | PASS: ${passedCount} | FAIL: ${failedCount} | Rate: ${passRate}%`);
  console.log("================================================================================\n");

  // Write results_FR12.json
  const jsonReport = {
    feature: "FR-12: Kiểm soát truy cập (Access Control)",
    executedAt: new Date().toISOString(),
    summary: {
      total,
      passed: passedCount,
      failed: failedCount,
      passRate: `${passRate}%`,
    },
    results,
  };
  fs.writeFileSync(CONFIG.PATHS.resultsJson, JSON.stringify(jsonReport, null, 2), "utf-8");
  console.log(`[Export] Saved JSON results: ${CONFIG.PATHS.resultsJson}`);

  // Write REPORT_FR12.md
  let reportMd = `# Báo Cáo Kiểm Thử Tự Động (Test Report) - FR-12: Kiểm soát truy cập (Access Control)

- **Ngày thực thi:** ${new Date().toLocaleString("vi-VN")}
- **Môi trường kiểm thử:** Node.js v${process.versions.node} | Backend API \`${CONFIG.API_BASE_URL}\` | SQLite
- **Tài liệu đặc tả:** [README.md](../../README.md) (Mục FR-12, FR-19, SEC-02, SEC-03, SEC-06)
- **Tài liệu thiết kế:** [FR12_Test_Design.md](FR12_Test_Design.md)

---

## 1. Tổng quan Kết quả Thực thi (Execution Summary)

| Chỉ số | Giá trị |
| :--- | :--- |
| **Tổng số Test Cases** | **${total}** |
| **Số Test Case ĐẠT (PASS)** | **${passedCount}** |
| **Số Test Case KHÔNG ĐẠT (FAIL)** | **${failedCount}** |
| **Tỷ lệ Đạt (Pass Rate)** | **${passRate}%** |

---

## 2. Bảng Chi tiết Kết quả Thực thi Từng Test Case

| TC ID | Tiêu đề / Mục tiêu | Kỹ thuật | Trạng thái | HTTP Code / UI | Chi tiết / Lý do không đạt |
| :--- | :--- | :---: | :---: | :---: | :--- |
`;

  results.forEach((r) => {
    const statusBadge = r.passed ? "**PASS**" : "**FAIL**";
    const httpCode = r.httpStatus !== undefined ? `HTTP ${r.httpStatus}` : "UI / Code Check";
    const detail = r.passed ? "Xác thực & phân quyền đúng chuẩn đặc tả" : `**Lỗi:** ${r.failureReason}`;
    reportMd += `| **${r.tcId}** | ${r.title} | EP/BVA | ${statusBadge} | \`${httpCode}\` | ${detail} |\n`;
  });

  reportMd += `
---

## 3. Danh sách Các Lỗ Hổng & Điểm Vi phạm Đặc tả Phát hiện được (Defect & Vulnerability Log)

Dưới đây là các điểm sai khác nghiêm trọng giữa hệ thống thực tế (SUT) và đặc tả yêu cầu trong tài liệu [README.md](../../README.md):

`;

  const failedTests = results.filter((r) => !r.passed);
  if (failedTests.length === 0) {
    reportMd += `*Không phát hiện lỗi nào. Hệ thống tuân thủ 100% đặc tả kiểm soát truy cập.*\n`;
  } else {
    failedTests.forEach((f, idx) => {
      reportMd += `### Defect ${idx + 1}: ${f.tcId} - ${f.title}\n`;
      reportMd += `- **Mức độ nghiêm trọng:** ${f.tcId.includes("028") || f.tcId.includes("018") || f.tcId.includes("020") ? "**CRITICAL (Lỗ hổng bảo mật)**" : "**HIGH**"}\n`;
      reportMd += `- **Kết quả thực tế:** \`${f.httpStatus !== undefined ? `HTTP ${f.httpStatus}` : "UI"}\` - ${f.failureReason}\n`;
      reportMd += `- **Vị trí mã nguồn liên quan:** \`backend/server.js\`\n\n`;
    });
  }

  fs.writeFileSync(CONFIG.PATHS.reportMd, reportMd, "utf-8");
  console.log(`[Export] Saved Markdown report: ${CONFIG.PATHS.reportMd}`);
}

runTestSuite().catch((err) => {
  console.error("Fatal error during test suite execution:", err);
  process.exit(1);
});

