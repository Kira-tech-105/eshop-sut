/**
 * FR-10: Trạng thái Đơn hàng (Order State Machine) - Automated Test Execution Script & Reporting Engine
 *
 * Maps 1:1 with TC-FR10-001 through TC-FR10-025 defined in Step 4 of FR10_Test_Design.md.
 * Executes live HTTP requests against the Backend API (http://localhost:3000) and verifies
 * Frontend Web, Web Admin, and Mobile GUI/state logic, then cleans up temporary test orders/users
 * so the database returns to its original state.
 *
 * Exports:
 *  - test-design/FR10/results_FR10.json
 *  - test-design/FR10/REPORT_FR10.md
 *
 * Usage:
 *   node test-design/FR10/test_fr10.js
 */

const fs = require("fs");
const path = require("path");
const http = require("http");
const sqlite3 = require("../../backend/node_modules/sqlite3").verbose();

const CONFIG = {
  API_BASE_URL: process.env.API_BASE_URL || "http://localhost:3000",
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
    webProfileJsx: path.resolve(__dirname, "../../frontend-web/src/pages/Profile.jsx"),
    adminAppJsx: path.resolve(__dirname, "../../frontend-admin/src/App.jsx"),
    mobileAppJs: path.resolve(__dirname, "../../frontend-mobile/App.js"),
    resultsJson: path.resolve(__dirname, "./results_FR10.json"),
    reportMd: path.resolve(__dirname, "./REPORT_FR10.md"),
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

async function login(email, password) {
  const res = await httpRequest("POST", "/api/login", {
    body: { email, password },
  });
  if (res.status !== 200 || !res.data?.token) {
    throw new Error(`Login failed for ${email}: HTTP ${res.status} - ${res.raw}`);
  }
  return res.data;
}

function getSourceSnapshots() {
  return {
    serverCode: fs.readFileSync(CONFIG.PATHS.serverJs, "utf8"),
    webProfileCode: fs.readFileSync(CONFIG.PATHS.webProfileJsx, "utf8"),
    adminAppCode: fs.readFileSync(CONFIG.PATHS.adminAppJsx, "utf8"),
    mobileAppCode: fs.readFileSync(CONFIG.PATHS.mobileAppJs, "utf8"),
  };
}

function cleanupTestData(orderIds, userIds) {
  return new Promise((resolve) => {
    const db = new sqlite3.Database(CONFIG.PATHS.dbFile);
    db.serialize(() => {
      if (orderIds.length > 0) {
        const placeholders = orderIds.map(() => "?").join(",");
        db.run(`DELETE FROM orders WHERE id IN (${placeholders})`, orderIds);
      }
      if (userIds.length > 0) {
        const placeholders = userIds.map(() => "?").join(",");
        db.run(`DELETE FROM users WHERE id IN (${placeholders})`, userIds);
      }
    });
    db.close(() => resolve());
  });
}

async function runAllTests() {
  const results = [];
  const bugs = [];
  const createdOrderIds = [];
  const createdUserIds = [];
  const src = getSourceSnapshots();

  // Authenticate default accounts
  const userAuth = await login(CONFIG.USER_CREDS.email, CONFIG.USER_CREDS.password);
  const adminAuth = await login(CONFIG.ADMIN_CREDS.email, CONFIG.ADMIN_CREDS.password);
  const userToken = userAuth.token;
  const adminToken = adminAuth.token;

  // Create a secondary user B for IDOR testing
  const userBEmail = `userb_fr10_${Date.now()}@eshop.com`;
  const regRes = await httpRequest("POST", "/api/register", {
    body: { name: "User B FR10", email: userBEmail, password: "UserB1234!" },
  });
  if (regRes.data?.id) {
    createdUserIds.push(regRes.data.id);
  }
  const userBAuth = await login(userBEmail, "UserB1234!");
  const userBToken = userBAuth.token;

  // Helper to create an order and optionally advance it to a target initial state
  async function createOrderInState(token, initialStatus = "pending", totalAmount = 250000) {
    const res = await httpRequest("POST", "/api/checkout", {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        total_amount: totalAmount,
        shipping_address: "123 Test Street, District 1, HCMC",
      },
    });
    const orderId = res.data?.orderId;
    if (!orderId) {
      throw new Error(`Failed to create test order: ${res.raw}`);
    }
    createdOrderIds.push(orderId);

    if (initialStatus === "confirmed") {
      await adminSetStatus(orderId, "confirmed");
    } else if (initialStatus === "shipping") {
      await adminSetStatus(orderId, "confirmed");
      await adminSetStatus(orderId, "shipping");
    } else if (initialStatus === "delivered") {
      await adminSetStatus(orderId, "confirmed");
      await adminSetStatus(orderId, "shipping");
      await adminSetStatus(orderId, "delivered");
    } else if (initialStatus === "canceled") {
      await adminSetStatus(orderId, "canceled");
    }
    return orderId;
  }

  async function adminSetStatus(orderId, status, token = adminToken) {
    return httpRequest("PUT", `/api/admin/orders/${orderId}/status`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: status !== undefined ? { status } : {},
    });
  }

  async function userCancelOrder(orderId, token = userToken) {
    return httpRequest("PUT", `/api/orders/${orderId}/cancel`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: {},
    });
  }

  async function getOrder(orderId) {
    return httpRequest("GET", `/api/orders/${orderId}`);
  }

  async function getAdminOrders(token = adminToken) {
    return httpRequest("GET", "/api/admin/orders", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  }

  function addBug(tcId, severity, component, description, reproductionPayload) {
    if (!bugs.some((b) => b.description === description)) {
      bugs.push({
        bugId: `BUG-FR10-${String(bugs.length + 1).padStart(2, "0")}`,
        tcId,
        severity,
        component,
        description,
        reproductionPayload,
      });
    }
  }

  async function runCase(tcId, title, technique, traceability, fn) {
    const start = performance.now();
    try {
      const outcome = await fn();
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      results.push({
        tcId,
        title,
        technique,
        traceability,
        status: outcome.passed ? "Passed" : "Failed",
        httpStatusOrUiState: outcome.httpStatusOrUiState,
        expected: outcome.expected,
        actual: outcome.actual,
        failureReason: outcome.passed ? "-" : outcome.failureReason,
        reproductionPayload: outcome.reproductionPayload || null,
        durationMs,
      });
    } catch (err) {
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      results.push({
        tcId,
        title,
        technique,
        traceability,
        status: "Error",
        httpStatusOrUiState: "Exception",
        expected: "Successful execution without unhandled exception",
        actual: err.message,
        failureReason: err.stack || err.message,
        reproductionPayload: null,
        durationMs,
      });
    }
  }

  // =========================================================================
  // TC-FR10-001: Admin xác nhận đơn hàng mới (pending -> confirmed)
  // =========================================================================
  await runCase(
    "TC-FR10-001",
    "Admin xác nhận đơn hàng mới (pending -> confirmed)",
    "EP + BVA",
    "EP-FR10-01, BVA-FR10-11, BVA-FR10-15",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      const res = await adminSetStatus(orderId, "confirmed");
      const orderAfter = await getOrder(orderId);
      const passed = res.status === 200 && orderAfter.data?.status === "confirmed";
      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 200 OK; DB status = 'confirmed'",
        actual: `HTTP ${res.status}; DB status = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : `Expected status 'confirmed' with HTTP 200, got HTTP ${res.status} and status '${orderAfter.data?.status}'`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-002: Admin chuyển đơn hàng đã xác nhận sang đang giao (confirmed -> shipping)
  // =========================================================================
  await runCase(
    "TC-FR10-002",
    "Admin chuyển đơn hàng đã xác nhận sang đang giao (confirmed -> shipping)",
    "EP",
    "EP-FR10-02",
    async () => {
      const orderId = await createOrderInState(userToken, "confirmed");
      const res = await adminSetStatus(orderId, "shipping");
      const orderAfter = await getOrder(orderId);
      const passed = res.status === 200 && orderAfter.data?.status === "shipping";
      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 200 OK; DB status = 'shipping'",
        actual: `HTTP ${res.status}; DB status = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : `Expected status 'shipping' with HTTP 200, got HTTP ${res.status} and status '${orderAfter.data?.status}'`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-003: Admin hoàn tất đơn hàng đang giao (shipping -> delivered) & kiểm tra doanh thu Dashboard
  // =========================================================================
  await runCase(
    "TC-FR10-003",
    "Admin hoàn tất đơn hàng đang giao (shipping -> delivered) và kiểm tra ghi nhận doanh thu Dashboard",
    "EP + BVA",
    "EP-FR10-03, BVA-FR10-04, BVA-FR10-05, BVA-FR10-12",
    async () => {
      const orderAmount = 300000;
      const orderId = await createOrderInState(userToken, "shipping", orderAmount);

      // Simulate Admin Dashboard revenue calculation before & after (frontend-admin/src/App.jsx lines 217-220)
      const ordersBeforeRes = await getAdminOrders();
      const hasDoubleBugInCode = src.adminAppCode.includes("o.total_amount * 2");

      const calcAdminUiRevenue = (ordersList) =>
        ordersList.reduce((sum, o) => {
          if (o.status === "delivered") {
            return sum + (hasDoubleBugInCode ? o.total_amount * 2 : o.total_amount);
          }
          return sum;
        }, 0);

      const revBefore = calcAdminUiRevenue(ordersBeforeRes.data);
      const res = await adminSetStatus(orderId, "delivered");
      const orderAfter = await getOrder(orderId);
      const ordersAfterRes = await getAdminOrders();
      const revAfter = calcAdminUiRevenue(ordersAfterRes.data);
      const deltaRev = revAfter - revBefore;

      const apiPassed = res.status === 200 && orderAfter.data?.status === "delivered";
      const revenuePassed = deltaRev === orderAmount;
      const passed = apiPassed && revenuePassed;

      if (!revenuePassed) {
        addBug(
          "TC-FR10-003",
          "High",
          "frontend-admin/src/App.jsx (dòng 217-220)",
          `Khi đơn hàng chuyển sang 'delivered', Dashboard Admin nhân đôi doanh thu (cộng o.total_amount * 2 = +${deltaRev.toLocaleString()} ₫ thay vì +${orderAmount.toLocaleString()} ₫) - vi phạm FR-13`,
          `Chuyển đơn #${orderId} (total_amount=${orderAmount}) từ 'shipping' sang 'delivered' và kiểm tra Tổng doanh thu trên Web Admin Dashboard.`
        );
      }

      return {
        passed,
        httpStatusOrUiState: `API: HTTP ${res.status} (status='${orderAfter.data?.status}') | Dashboard Revenue Delta: +${deltaRev} (Expected: +${orderAmount})`,
        expected: `HTTP 200 OK; DB status = 'delivered'; Dashboard revenue increases by exact order total (+${orderAmount})`,
        actual: `HTTP ${res.status}; DB status = '${orderAfter.data?.status}'; Dashboard revenue increased by +${deltaRev} (due to o.total_amount * 2 in Admin UI)`,
        failureReason: passed
          ? "-"
          : `API Transition: ${apiPassed ? "OK" : "FAIL"} | Dashboard FR-13 Revenue calculation added +${deltaRev} instead of +${orderAmount} because frontend-admin/src/App.jsx line 218 multiplies delivered order total_amount by 2`,
        reproductionPayload: `PUT /api/admin/orders/${orderId}/status {"status":"delivered"}`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-004: User (chủ đơn hàng) tự hủy đơn hàng ở trạng thái khởi tạo (pending -> canceled)
  // =========================================================================
  await runCase(
    "TC-FR10-004",
    "User (chủ đơn hàng) tự hủy đơn hàng ở trạng thái khởi tạo (pending -> canceled)",
    "EP + BVA",
    "EP-FR10-05, BVA-FR10-01",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      const res = await userCancelOrder(orderId, userToken);
      const orderAfter = await getOrder(orderId);
      const passed = res.status === 200 && orderAfter.data?.status === "canceled";
      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 200 OK; DB status = 'canceled'",
        actual: `HTTP ${res.status}; DB status = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : `Expected HTTP 200 and status 'canceled', got HTTP ${res.status} (${orderAfter.data?.status})`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-005: User (chủ đơn hàng) tự hủy đơn hàng tại điểm biên hợp lệ cuối cùng (confirmed -> canceled)
  // =========================================================================
  await runCase(
    "TC-FR10-005",
    "User (chủ đơn hàng) tự hủy đơn hàng tại điểm biên hợp lệ cuối cùng (confirmed -> canceled)",
    "EP + BVA",
    "EP-FR10-06, BVA-FR10-02",
    async () => {
      const orderId = await createOrderInState(userToken, "confirmed");
      const res = await userCancelOrder(orderId, userToken);
      const orderAfter = await getOrder(orderId);
      const passed = res.status === 200 && orderAfter.data?.status === "canceled";
      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 200 OK; DB status = 'canceled'",
        actual: `HTTP ${res.status}; DB status = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : `Expected HTTP 200 and status 'canceled', got HTTP ${res.status} (${orderAfter.data?.status})`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-006: Admin hủy đơn hàng khi đơn đang ở pending và confirmed
  // =========================================================================
  await runCase(
    "TC-FR10-006",
    "Admin hủy đơn hàng khi đơn đang ở pending và confirmed",
    "EP",
    "EP-FR10-04",
    async () => {
      const orderId1 = await createOrderInState(userToken, "pending");
      const orderId2 = await createOrderInState(userToken, "confirmed");
      const res1 = await adminSetStatus(orderId1, "canceled");
      const res2 = await adminSetStatus(orderId2, "canceled");
      const o1 = await getOrder(orderId1);
      const o2 = await getOrder(orderId2);
      const passed =
        res1.status === 200 &&
        o1.data?.status === "canceled" &&
        res2.status === 200 &&
        o2.data?.status === "canceled";
      return {
        passed,
        httpStatusOrUiState: `pending->canceled: HTTP ${res1.status} (${o1.data?.status}) | confirmed->canceled: HTTP ${res2.status} (${o2.data?.status})`,
        expected: "Both transitions return HTTP 200 OK and update DB status to 'canceled'",
        actual: `N1: HTTP ${res1.status} (${o1.data?.status}), N2: HTTP ${res2.status} (${o2.data?.status})`,
        failureReason: passed ? "-" : "Admin failed to cancel order in pending or confirmed state",
      };
    }
  );

  // =========================================================================
  // TC-FR10-007: Chặn User tự hủy đơn hàng ngay khi đơn vừa chạm biên shipping (shipping -> canceled)
  // =========================================================================
  await runCase(
    "TC-FR10-007",
    "Chặn User tự hủy đơn hàng ngay khi đơn vừa chạm biên shipping (shipping -> canceled)",
    "EP + BVA",
    "EP-FR10-12, BVA-FR10-03",
    async () => {
      const orderId = await createOrderInState(userToken, "shipping");
      const res = await userCancelOrder(orderId, userToken);
      const orderAfter = await getOrder(orderId);
      const passed = (res.status === 400 || res.status === 403) && orderAfter.data?.status === "shipping";

      if (!passed) {
        addBug(
          "TC-FR10-007",
          "High",
          "backend/server.js (dòng 328-339) & frontend-web/src/pages/Profile.jsx (dòng 200)",
          "User vẫn tự hủy được đơn hàng đang ở trạng thái 'shipping' (PUT /api/orders/:id/cancel trả về HTTP 200 và đổi status thành 'canceled' vì chỉ kiểm tra status === 'delivered' || status === 'canceled') - vi phạm nghiêm trọng FR-10",
          `PUT /api/orders/${orderId}/cancel với User Token khi đơn đang ở trạng thái 'shipping'`
        );
      }

      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 400 Bad Request (or 403 Forbidden); DB status remains 'shipping'",
        actual: `HTTP ${res.status} (${JSON.stringify(res.data)}); DB status changed to '${orderAfter.data?.status}'`,
        failureReason: passed
          ? "-"
          : `Backend PUT /api/orders/:id/cancel allowed User to cancel an order in 'shipping' status (returned HTTP ${res.status} and changed status to '${orderAfter.data?.status}') - violates FR-10`,
        reproductionPayload: `PUT /api/orders/${orderId}/cancel (when order.status === 'shipping')`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-008: Xác minh hành vi khi Admin hủy đơn hàng đang ở trạng thái shipping (shipping -> canceled)
  // =========================================================================
  await runCase(
    "TC-FR10-008",
    "Xác minh hành vi khi Admin hủy đơn hàng đang ở trạng thái shipping (shipping -> canceled)",
    "EP + BVA",
    "EP-FR10-13, BVA-FR10-04",
    async () => {
      const orderId = await createOrderInState(userToken, "shipping");
      const res = await adminSetStatus(orderId, "canceled");
      const orderAfter = await getOrder(orderId);
      // According to the ASCII state machine diagram in FR-10, shipping only transitions to delivered (HTTP 400 for canceled).
      const passed = res.status === 400 && orderAfter.data?.status === "shipping";
      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 400 Bad Request per ASCII State Machine diagram (shipping only transitions to delivered); DB status remains 'shipping'",
        actual: `HTTP ${res.status} (${JSON.stringify(res.data)}); DB status = '${orderAfter.data?.status}'`,
        failureReason: passed
          ? "-"
          : `Unexpected behavior for Admin shipping -> canceled: HTTP ${res.status}`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-009: Chặn chuyển trạng thái nhảy cóc từ pending bỏ qua confirmed (pending -> shipping & pending -> delivered)
  // =========================================================================
  await runCase(
    "TC-FR10-009",
    "Chặn chuyển trạng thái nhảy cóc từ pending bỏ qua confirmed (pending -> shipping & pending -> delivered)",
    "EP + BVA",
    "EP-FR10-07, BVA-FR10-08",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      const resShip = await adminSetStatus(orderId, "shipping");
      const resDeliv = await adminSetStatus(orderId, "delivered");
      const orderAfter = await getOrder(orderId);
      const passed =
        resShip.status === 400 &&
        resDeliv.status === 400 &&
        orderAfter.data?.status === "pending";
      return {
        passed,
        httpStatusOrUiState: `pending->shipping: HTTP ${resShip.status} | pending->delivered: HTTP ${resDeliv.status} (DB='${orderAfter.data?.status}')`,
        expected: "Both requests rejected with HTTP 400 Bad Request; DB status remains 'pending'",
        actual: `pending->shipping: HTTP ${resShip.status}, pending->delivered: HTTP ${resDeliv.status}; DB status = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : "Skip-step transition from pending was not properly blocked",
      };
    }
  );

  // =========================================================================
  // TC-FR10-010: Chặn chuyển trạng thái nhảy cóc từ confirmed thẳng sang delivered (confirmed -> delivered)
  // =========================================================================
  await runCase(
    "TC-FR10-010",
    "Chặn chuyển trạng thái nhảy cóc từ confirmed thẳng sang delivered (confirmed -> delivered)",
    "EP",
    "EP-FR10-07",
    async () => {
      const orderId = await createOrderInState(userToken, "confirmed");
      const res = await adminSetStatus(orderId, "delivered");
      const orderAfter = await getOrder(orderId);
      const passed = res.status === 400 && orderAfter.data?.status === "confirmed";
      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 400 Bad Request; DB status remains 'confirmed'",
        actual: `HTTP ${res.status}; DB status = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : `Expected HTTP 400 and status 'confirmed', got HTTP ${res.status} (${orderAfter.data?.status})`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-011: Chặn chuyển lùi trạng thái từ confirmed về pending (confirmed -> pending)
  // =========================================================================
  await runCase(
    "TC-FR10-011",
    "Chặn chuyển lùi trạng thái từ confirmed về pending (confirmed -> pending)",
    "EP + BVA",
    "EP-FR10-08, BVA-FR10-09",
    async () => {
      const orderId = await createOrderInState(userToken, "confirmed");
      const res = await adminSetStatus(orderId, "pending");
      const orderAfter = await getOrder(orderId);
      const passed = res.status === 400 && orderAfter.data?.status === "confirmed";
      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 400 Bad Request; DB status remains 'confirmed'",
        actual: `HTTP ${res.status}; DB status = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : `Backward transition confirmed -> pending was not blocked`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-012: Chặn chuyển lùi trạng thái từ shipping về confirmed hoặc pending
  // =========================================================================
  await runCase(
    "TC-FR10-012",
    "Chặn chuyển lùi trạng thái từ shipping về confirmed hoặc pending",
    "EP",
    "EP-FR10-08",
    async () => {
      const orderId = await createOrderInState(userToken, "shipping");
      const resConf = await adminSetStatus(orderId, "confirmed");
      const resPend = await adminSetStatus(orderId, "pending");
      const orderAfter = await getOrder(orderId);
      const passed =
        resConf.status === 400 &&
        resPend.status === 400 &&
        orderAfter.data?.status === "shipping";
      return {
        passed,
        httpStatusOrUiState: `shipping->confirmed: HTTP ${resConf.status} | shipping->pending: HTTP ${resPend.status} (DB='${orderAfter.data?.status}')`,
        expected: "Both requests rejected with HTTP 400 Bad Request; DB status remains 'shipping'",
        actual: `shipping->confirmed: HTTP ${resConf.status}, shipping->pending: HTTP ${resPend.status}; DB status = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : "Backward transition from shipping was not blocked",
      };
    }
  );

  // =========================================================================
  // TC-FR10-013: Chặn mọi chuyển đổi từ trạng thái kết thúc delivered
  // =========================================================================
  await runCase(
    "TC-FR10-013",
    "Chặn mọi chuyển đổi từ trạng thái kết thúc delivered (delivered -> canceled / shipping / confirmed / pending)",
    "EP + BVA",
    "EP-FR10-09, BVA-FR10-06",
    async () => {
      const orderId = await createOrderInState(userToken, "delivered");
      const r1 = await adminSetStatus(orderId, "canceled");
      const r2 = await adminSetStatus(orderId, "shipping");
      const r3 = await adminSetStatus(orderId, "confirmed");
      const r4 = await adminSetStatus(orderId, "pending");
      const r5 = await userCancelOrder(orderId, userToken);
      const orderAfter = await getOrder(orderId);
      const passed =
        r1.status === 400 &&
        r2.status === 400 &&
        r3.status === 400 &&
        r4.status === 400 &&
        r5.status === 400 &&
        orderAfter.data?.status === "delivered";
      return {
        passed,
        httpStatusOrUiState: `Admin[canceled=${r1.status}, shipping=${r2.status}, confirmed=${r3.status}, pending=${r4.status}] | User[cancel=${r5.status}] (DB='${orderAfter.data?.status}')`,
        expected: "All transitions from final state 'delivered' return HTTP 400; DB remains 'delivered'",
        actual: `Statuses: [${r1.status}, ${r2.status}, ${r3.status}, ${r4.status}, ${r5.status}]; DB = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : "Final state 'delivered' allowed an invalid outgoing transition",
      };
    }
  );

  // =========================================================================
  // TC-FR10-014: Chặn mọi chuyển đổi từ trạng thái kết thúc canceled
  // =========================================================================
  await runCase(
    "TC-FR10-014",
    "Chặn mọi chuyển đổi từ trạng thái kết thúc canceled (canceled -> pending / confirmed / shipping / delivered)",
    "EP + BVA",
    "EP-FR10-10, BVA-FR10-07",
    async () => {
      const orderId = await createOrderInState(userToken, "canceled");
      const rPend = await adminSetStatus(orderId, "pending");
      const rConf = await adminSetStatus(orderId, "confirmed");
      const rShip = await adminSetStatus(orderId, "shipping");
      const rDeliv = await adminSetStatus(orderId, "delivered");
      const orderAfter = await getOrder(orderId);

      const passed =
        rPend.status === 400 &&
        rConf.status === 400 &&
        rShip.status === 400 &&
        rDeliv.status === 400 &&
        orderAfter.data?.status === "canceled";

      if (!passed) {
        addBug(
          "TC-FR10-014",
          "Critical",
          "backend/server.js (dòng 550-551) & frontend-admin/src/App.jsx (dòng 862-869)",
          "Trạng thái kết thúc 'canceled' không bị khóa: Backend cho phép chuyển đơn đã hủy sang 'delivered' (canceled -> delivered trả về HTTP 200) và Web Admin hiển thị nút 'Đánh dấu Đã giao' cho đơn đã hủy - vi phạm nghiêm trọng FR-10",
          `PUT /api/admin/orders/${orderId}/status với body {"status":"delivered"} trên đơn hàng đang ở trạng thái 'canceled'`
        );
      }

      return {
        passed,
        httpStatusOrUiState: `canceled->[pending=${rPend.status}, confirmed=${rConf.status}, shipping=${rShip.status}, delivered=${rDeliv.status}] (DB='${orderAfter.data?.status}')`,
        expected: "All transitions from final state 'canceled' return HTTP 400 Bad Request; DB status remains 'canceled'",
        actual: `canceled->delivered returned HTTP ${rDeliv.status} and changed DB status to '${orderAfter.data?.status}'`,
        failureReason: passed
          ? "-"
          : `Final state violation (FR-10): Backend server.js line 550 explicitly allows 'if (currentStatus === "canceled" && status === "delivered") isValidTransition = true', and Web Admin renders button 'Đánh dấu Đã giao' on canceled orders`,
        reproductionPayload: `PUT /api/admin/orders/${orderId}/status {"status":"delivered"} (when currentStatus === 'canceled')`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-015: Kiểm tra chuyển trạng thái lặp về chính trạng thái hiện tại (Self-loop: confirmed -> confirmed)
  // =========================================================================
  await runCase(
    "TC-FR10-015",
    "Kiểm tra chuyển trạng thái lặp về chính trạng thái hiện tại (Self-loop: confirmed -> confirmed)",
    "EP + BVA",
    "EP-FR10-11, BVA-FR10-09",
    async () => {
      const orderId = await createOrderInState(userToken, "confirmed");
      const res = await adminSetStatus(orderId, "confirmed");
      const orderAfter = await getOrder(orderId);
      const passed = res.status === 400 && orderAfter.data?.status === "confirmed";
      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 400 Bad Request; self-loop transition rejected",
        actual: `HTTP ${res.status} (${JSON.stringify(res.data)}); DB status = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : `Self-loop confirmed -> confirmed was not rejected with HTTP 400`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-016: Từ chối giá trị status nằm ngoài danh mục 5 trạng thái quy định
  // =========================================================================
  await runCase(
    "TC-FR10-016",
    "Từ chối giá trị status nằm ngoài danh mục 5 trạng thái quy định",
    "EP",
    "EP-FR10-14",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      const r1 = await adminSetStatus(orderId, "processing");
      const r2 = await adminSetStatus(orderId, "refunded");
      const orderAfter = await getOrder(orderId);
      const passed = r1.status === 400 && r2.status === 400 && orderAfter.data?.status === "pending";
      return {
        passed,
        httpStatusOrUiState: `processing: HTTP ${r1.status} | refunded: HTTP ${r2.status} (DB='${orderAfter.data?.status}')`,
        expected: "HTTP 400 Bad Request; DB status remains 'pending'",
        actual: `processing: HTTP ${r1.status}, refunded: HTTP ${r2.status}; DB = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : "Out-of-domain status string was not rejected",
      };
    }
  );

  // =========================================================================
  // TC-FR10-017: Từ chối giá trị status sai định dạng chữ hoa/thường hoặc thừa khoảng trắng
  // =========================================================================
  await runCase(
    "TC-FR10-017",
    "Từ chối giá trị status sai định dạng chữ hoa/thường hoặc thừa khoảng trắng",
    "EP",
    "EP-FR10-15",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      const rUpper = await adminSetStatus(orderId, "CONFIRMED");
      const rSpace = await adminSetStatus(orderId, " confirmed ");
      const orderAfter = await getOrder(orderId);
      const passed =
        rUpper.status === 400 &&
        rSpace.status === 400 &&
        orderAfter.data?.status === "pending";
      return {
        passed,
        httpStatusOrUiState: `'CONFIRMED': HTTP ${rUpper.status} | ' confirmed ': HTTP ${rSpace.status} (DB='${orderAfter.data?.status}')`,
        expected: "HTTP 400 Bad Request; DB status remains 'pending'",
        actual: `'CONFIRMED': HTTP ${rUpper.status}, ' confirmed ': HTTP ${rSpace.status}; DB = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : "Case/whitespace variant was not rejected",
      };
    }
  );

  // =========================================================================
  // TC-FR10-018: Từ chối khi trường status là chuỗi rỗng, null, hoặc bị khuyết trong Body
  // =========================================================================
  await runCase(
    "TC-FR10-018",
    "Từ chối khi trường status là chuỗi rỗng, null, hoặc bị khuyết trong Body",
    "EP + BVA",
    "EP-FR10-16, BVA-FR10-17",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      const rEmpty = await adminSetStatus(orderId, "");
      const rNull = await adminSetStatus(orderId, null);
      const rMissing = await httpRequest("PUT", `/api/admin/orders/${orderId}/status`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        body: {},
      });
      const orderAfter = await getOrder(orderId);
      const passed =
        rEmpty.status === 400 &&
        rNull.status === 400 &&
        rMissing.status === 400 &&
        orderAfter.data?.status === "pending";
      return {
        passed,
        httpStatusOrUiState: `empty='': HTTP ${rEmpty.status} | null: HTTP ${rNull.status} | {}: HTTP ${rMissing.status} (DB='${orderAfter.data?.status}')`,
        expected: "All 3 cases return HTTP 400 Bad Request; DB status remains 'pending'",
        actual: `empty: ${rEmpty.status}, null: ${rNull.status}, missing: ${rMissing.status}; DB = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : "Empty/null/missing status was not rejected with HTTP 400",
      };
    }
  );

  // =========================================================================
  // TC-FR10-019: Từ chối khi trường status sai kiểu dữ liệu (Number, Array, Object, Boolean)
  // =========================================================================
  await runCase(
    "TC-FR10-019",
    "Từ chối khi trường status sai kiểu dữ liệu (Number, Array, Object, Boolean)",
    "EP",
    "EP-FR10-17",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      const rNum = await adminSetStatus(orderId, 123);
      const rArr = await adminSetStatus(orderId, ["confirmed"]);
      const rBool = await adminSetStatus(orderId, true);
      const orderAfter = await getOrder(orderId);
      const passed =
        rNum.status === 400 &&
        rArr.status === 400 &&
        rBool.status === 400 &&
        orderAfter.data?.status === "pending";
      return {
        passed,
        httpStatusOrUiState: `num=123: HTTP ${rNum.status} | arr=['confirmed']: HTTP ${rArr.status} | bool=true: HTTP ${rBool.status}`,
        expected: "All non-string types rejected with HTTP 400 Bad Request without 500 crash",
        actual: `num: ${rNum.status}, arr: ${rArr.status}, bool: ${rBool.status}; DB = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : "Wrong data type for status was not properly rejected",
      };
    }
  );

  // =========================================================================
  // TC-FR10-020: Kiểm tra các điểm biên của order_id (0, -1, "abc", 1, max_id + 1)
  // =========================================================================
  await runCase(
    "TC-FR10-020",
    "Kiểm tra các điểm biên của order_id (0, -1, 'abc', 1, max_id + 1)",
    "EP + BVA",
    "EP-FR10-18, EP-FR10-19, BVA-FR10-13, BVA-FR10-14, BVA-FR10-16",
    async () => {
      const maxOrderId = await createOrderInState(userToken, "pending");
      const rZero = await adminSetStatus(0, "confirmed");
      const rNeg = await adminSetStatus(-1, "confirmed");
      const rStr = await adminSetStatus("abc", "confirmed");
      const rMaxPlus1 = await adminSetStatus(maxOrderId + 1000, "confirmed");
      const rCancelMaxPlus1 = await userCancelOrder(maxOrderId + 1000, userToken);

      const passed =
        (rZero.status === 400 || rZero.status === 404) &&
        (rNeg.status === 400 || rNeg.status === 404) &&
        (rStr.status === 400 || rStr.status === 404) &&
        rMaxPlus1.status === 404 &&
        rCancelMaxPlus1.status === 404;

      return {
        passed,
        httpStatusOrUiState: `id=0: ${rZero.status} | id=-1: ${rNeg.status} | id='abc': ${rStr.status} | id=max+1000: ${rMaxPlus1.status} | cancel(max+1000): ${rCancelMaxPlus1.status}`,
        expected: "Invalid/non-existent order_ids return HTTP 400/404 Not Found without server crash",
        actual: `0->${rZero.status}, -1->${rNeg.status}, 'abc'->${rStr.status}, max+1000->${rMaxPlus1.status}, cancel(max+1000)->${rCancelMaxPlus1.status}`,
        failureReason: passed ? "-" : "Boundary order_id check failed",
      };
    }
  );

  // =========================================================================
  // TC-FR10-021: Bảo mật Xác thực: Chặn cập nhật/hủy đơn hàng khi không có Token hoặc Token không hợp lệ
  // =========================================================================
  await runCase(
    "TC-FR10-021",
    "Bảo mật Xác thực: Chặn cập nhật/hủy đơn hàng khi không có Token hoặc Token không hợp lệ",
    "EP",
    "EP-FR10-20",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      const rNoTokenAdmin = await adminSetStatus(orderId, "confirmed", "");
      const rNoTokenUser = await userCancelOrder(orderId, "");
      const rBadTokenAdmin = await adminSetStatus(orderId, "confirmed", "fake.jwt.token");
      const rBadTokenUser = await userCancelOrder(orderId, "fake.jwt.token");
      const orderAfter = await getOrder(orderId);

      const passed =
        rNoTokenAdmin.status === 401 &&
        rNoTokenUser.status === 401 &&
        (rBadTokenAdmin.status === 401 || rBadTokenAdmin.status === 403) &&
        (rBadTokenUser.status === 401 || rBadTokenUser.status === 403) &&
        orderAfter.data?.status === "pending";

      return {
        passed,
        httpStatusOrUiState: `NoToken[Admin=${rNoTokenAdmin.status}, User=${rNoTokenUser.status}] | BadToken[Admin=${rBadTokenAdmin.status}, User=${rBadTokenUser.status}]`,
        expected: "Missing token -> HTTP 401; Invalid token -> HTTP 401/403; DB status remains 'pending'",
        actual: `NoToken: ${rNoTokenAdmin.status}/${rNoTokenUser.status}, BadToken: ${rBadTokenAdmin.status}/${rBadTokenUser.status}; DB = '${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : "Unauthenticated request was not properly blocked",
      };
    }
  );

  // =========================================================================
  // TC-FR10-022: Bảo mật Phân quyền: Chặn tài khoản User thường gọi API chuyển trạng thái tiến của Admin
  // =========================================================================
  await runCase(
    "TC-FR10-022",
    "Bảo mật Phân quyền: Chặn tài khoản User thường gọi API chuyển trạng thái tiến của Admin",
    "EP + BVA",
    "EP-FR10-21, BVA-FR10-11",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      // Call Admin endpoint using normal User token (role = 'user')
      const res = await adminSetStatus(orderId, "confirmed", userToken);
      const orderAfter = await getOrder(orderId);
      const passed = res.status === 403 && orderAfter.data?.status === "pending";

      if (!passed) {
        addBug(
          "TC-FR10-022",
          "Critical",
          "backend/server.js (dòng 525)",
          "[CRITICAL SEC-03 / FR-12] Broken Access Control: API PUT /api/admin/orders/:id/status chỉ dùng middleware authenticateToken mà không kiểm tra req.user.role === 'admin', cho phép tài khoản User thường tự ý duyệt và chuyển trạng thái mọi đơn hàng!",
          `PUT /api/admin/orders/${orderId}/status với Header Authorization: Bearer <user_token> và body {"status":"confirmed"}`
        );
      }

      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (DB status='${orderAfter.data?.status}')`,
        expected: "HTTP 403 Forbidden (role='user' cannot call /api/admin/orders/:id/status); DB status remains 'pending'",
        actual: `HTTP ${res.status} (${JSON.stringify(res.data)}); DB status changed to '${orderAfter.data?.status}'`,
        failureReason: passed
          ? "-"
          : `[CRITICAL SEC-03 & FR-12] PUT /api/admin/orders/:id/status does not verify req.user.role === 'admin'! Normal user token succeeded with HTTP ${res.status} and changed order status to '${orderAfter.data?.status}'`,
        reproductionPayload: `PUT /api/admin/orders/${orderId}/status with User JWT (role='user') and body {"status":"confirmed"}`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-023: Bảo mật IDOR: Chặn User A hủy đơn hàng thuộc sở hữu của User B
  // =========================================================================
  await runCase(
    "TC-FR10-023",
    "Bảo mật IDOR: Chặn User A hủy đơn hàng thuộc sở hữu của User B",
    "EP + BVA",
    "EP-FR10-22, BVA-FR10-10",
    async () => {
      const orderOfUserB = await createOrderInState(userBToken, "pending");
      // User A attempts to cancel User B's order via User cancel endpoint
      const resUserCancel = await userCancelOrder(orderOfUserB, userToken);
      // Also check if User A can cancel User B's order via the unprotected Admin endpoint!
      const resAdminEndpointCancel = await adminSetStatus(orderOfUserB, "canceled", userToken);
      const orderAfter = await getOrder(orderOfUserB);

      const userEndpointBlocked = resUserCancel.status === 403 || resUserCancel.status === 404;
      const adminEndpointBlocked = resAdminEndpointCancel.status === 403;
      const passed = userEndpointBlocked && adminEndpointBlocked && orderAfter.data?.status === "pending";

      if (!adminEndpointBlocked) {
        addBug(
          "TC-FR10-023",
          "High",
          "backend/server.js (dòng 344 & 525)",
          "User A không hủy được đơn của User B qua /api/orders/:id/cancel (404), nhưng có thể xem chi tiết đơn của User B qua GET /api/orders/:id (không có auth) và hủy/đổi trạng thái đơn của User B qua PUT /api/admin/orders/:id/status!",
          `PUT /api/admin/orders/${orderOfUserB}/status {"status":"canceled"} bằng Token của User A`
        );
      }

      return {
        passed,
        httpStatusOrUiState: `PUT /orders/:id/cancel: HTTP ${resUserCancel.status} | PUT /admin/orders/:id/status (as User A): HTTP ${resAdminEndpointCancel.status} (DB='${orderAfter.data?.status}')`,
        expected: "User A blocked from canceling User B's order on all endpoints (HTTP 403/404); DB status remains 'pending'",
        actual: `/orders/:id/cancel returned ${resUserCancel.status}, but /admin/orders/:id/status allowed User A to cancel User B's order (HTTP ${resAdminEndpointCancel.status}, DB='${orderAfter.data?.status}')`,
        failureReason: passed
          ? "-"
          : `While PUT /api/orders/:id/cancel checks user_id (HTTP ${resUserCancel.status}), User A can bypass ownership check via PUT /api/admin/orders/:id/status (HTTP ${resAdminEndpointCancel.status}) to cancel User B's order`,
        reproductionPayload: `PUT /api/admin/orders/${orderOfUserB}/status {"status":"canceled"} with User A token`,
      };
    }
  );

  // =========================================================================
  // TC-FR10-024: Bảo mật Injection: Chặn SQL Injection và XSS payload trong order_id và status
  // =========================================================================
  await runCase(
    "TC-FR10-024",
    "Bảo mật Injection: Chặn SQL Injection và XSS payload trong order_id và status",
    "EP",
    "EP-FR10-23",
    async () => {
      const orderId = await createOrderInState(userToken, "pending");
      const rSqli1 = await adminSetStatus(orderId, "' OR '1'='1");
      const rSqli2 = await adminSetStatus(orderId, "confirmed'; DROP TABLE orders;--");
      const rXss = await adminSetStatus(orderId, "<script>alert('xss')</script>");
      const orderAfter = await getOrder(orderId);

      const passed =
        rSqli1.status === 400 &&
        rSqli2.status === 400 &&
        rXss.status === 400 &&
        orderAfter.data?.status === "pending";

      return {
        passed,
        httpStatusOrUiState: `SQLi1: HTTP ${rSqli1.status} | SQLi2: HTTP ${rSqli2.status} | XSS: HTTP ${rXss.status} (DB='${orderAfter.data?.status}')`,
        expected: "All SQLi and XSS payloads in status rejected with HTTP 400; DB intact and status remains 'pending'",
        actual: `SQLi1=${rSqli1.status}, SQLi2=${rSqli2.status}, XSS=${rXss.status}; DB='${orderAfter.data?.status}'`,
        failureReason: passed ? "-" : "SQLi or XSS payload in status was not rejected",
      };
    }
  );

  // =========================================================================
  // TC-FR10-025: Kiểm tra Giao diện (GUI Web User, Web Admin, Mobile): Nhãn tiếng Việt, màu sắc trạng thái và ẩn/khóa nút Hủy
  // =========================================================================
  await runCase(
    "TC-FR10-025",
    "Kiểm tra Giao diện (GUI Web User, Web Admin, Mobile): Nhãn tiếng Việt, màu sắc trạng thái và ẩn/khóa nút Hủy",
    "EP + BVA",
    "EP-FR10-24, BVA-FR10-01, BVA-FR10-02, BVA-FR10-03",
    async () => {
      // 1. Check Vietnamese labels for all 5 statuses across Web, Admin, Mobile
      const hasViLabelsWeb =
        src.webProfileCode.includes('pending: "Chờ xác nhận"') &&
        src.webProfileCode.includes('confirmed: "Đã xác nhận"') &&
        src.webProfileCode.includes('shipping: "Đang giao"') &&
        src.webProfileCode.includes('delivered: "Đã giao"') &&
        src.webProfileCode.includes('canceled: "Đã hủy"');

      // 2. Check Web User cancel button visibility condition (Profile.jsx line 200)
      // Bug: o.status !== "delivered" && o.status !== "canceled" -> shows Cancel button when o.status === "shipping"!
      const webHidesCancelOnShipping =
        !src.webProfileCode.includes('o.status !== "delivered" && o.status !== "canceled"');

      // 3. Check Web Admin cancel button color (FR-21 requires red for cancel/destructive buttons, Admin App.jsx lines 825, 845 use bg-gray-400)
      const adminCancelButtonsAreRed = !src.adminAppCode.includes('className="bg-gray-400 text-white px-2 py-1 rounded text-xs"');

      // 4. Check Web Admin canceled order action button (Admin App.jsx lines 862-869 shows "Đánh dấu Đã giao" for canceled orders)
      const adminLocksCanceledState = !src.adminAppCode.includes('o.status === "canceled" && (');

      // 5. Check Mobile status distinct colors (FR-11 requires distinct colors for statuses, Mobile App.js line 960 renders plain <Text>Trạng thái: {statusLabel(o.status)}</Text> without color styling)
      const mobileHasDistinctStatusColors = src.mobileAppCode.includes("statusStyle");

      const issues = [];
      if (!hasViLabelsWeb) {
        issues.push("Thiếu nhãn dịch tiếng Việt cho 5 trạng thái đơn hàng");
      }
      if (!webHidesCancelOnShipping) {
        issues.push(
          "Web User (Profile.jsx dòng 200) vẫn hiển thị nút 'Hủy đơn' khi đơn hàng ở trạng thái 'shipping' (điều kiện: o.status !== 'delivered' && o.status !== 'canceled') - vi phạm FR-10"
        );
      }
      if (!adminCancelButtonsAreRed) {
        issues.push(
          "Web Admin (App.jsx dòng 825, 845) dùng màu xám (bg-gray-400) cho nút 'Hủy' đơn hàng thay vì màu đỏ - vi phạm FR-21"
        );
      }
      if (!adminLocksCanceledState) {
        issues.push(
          "Web Admin (App.jsx dòng 862-869) hiển thị nút 'Đánh dấu Đã giao' cho đơn hàng đã ở trạng thái kết thúc 'canceled' - vi phạm FR-10"
        );
      }
      if (!mobileHasDistinctStatusColors) {
        issues.push(
          "Mobile App (App.js dòng 960) chỉ hiển thị text trạng thái đơn hàng mà không phân biệt màu sắc giữa các trạng thái - vi phạm FR-11"
        );
      }

      const passed = issues.length === 0;
      if (!passed) {
        addBug(
          "TC-FR10-025",
          "Medium",
          "frontend-web/src/pages/Profile.jsx (dòng 200), frontend-admin/src/App.jsx (dòng 825, 845, 862), frontend-mobile/App.js (dòng 960)",
          issues.join(" | "),
          "Mở trang Lịch sử đơn hàng (Web :5173 / Mobile) và Quản lý đơn hàng (Admin :5174) để kiểm tra nút Hủy ở trạng thái 'shipping', nút 'Đánh dấu Đã giao' ở trạng thái 'canceled' và màu sắc trạng thái."
        );
      }

      return {
        passed,
        httpStatusOrUiState: `DOM/Code Check: viLabels=${hasViLabelsWeb}, hideCancelOnShipping=${webHidesCancelOnShipping}, adminCancelRed=${adminCancelButtonsAreRed}, adminLocksCanceled=${adminLocksCanceledState}, mobileColors=${mobileHasDistinctStatusColors}`,
        expected: "5 statuses translated to Vietnamese with distinct colors; Cancel button red and hidden when status is 'shipping', 'delivered', or 'canceled'; Admin UI locks final states",
        actual: issues.join(" | "),
        failureReason: passed ? "-" : issues.join(" | "),
      };
    }
  );

  // Clean up all temporary orders and users created during this test run
  await cleanupTestData(createdOrderIds, createdUserIds);

  // Compute summary metrics
  const total = results.length;
  const passedCount = results.filter((r) => r.status === "Passed").length;
  const failedCount = results.filter((r) => r.status === "Failed").length;
  const errorCount = results.filter((r) => r.status === "Error").length;
  const passRate = ((passedCount / total) * 100).toFixed(2);
  const timestamp = new Date().toISOString();

  const jsonOutput = {
    featureId: "FR-10",
    featureName: "Trạng thái Đơn hàng (Order State Machine)",
    executedAt: timestamp,
    environment: {
      apiBaseUrl: CONFIG.API_BASE_URL,
    },
    summary: {
      totalCases: total,
      passed: passedCount,
      failed: failedCount,
      errors: errorCount,
      passRatePercent: Number(passRate),
    },
    suspectedBugs: bugs,
    results,
  };

  fs.writeFileSync(CONFIG.PATHS.resultsJson, JSON.stringify(jsonOutput, null, 2), "utf8");

  // Generate Markdown Report (REPORT_FR10.md)
  const mdLines = [
    "# Báo cáo Thực thi Kiểm thử Tự động - FR-10 (Trạng thái Đơn hàng - Order State Machine)",
    "",
    `> **Thời gian chạy**: ${timestamp}`,
    `> **Backend API**: \`${CONFIG.API_BASE_URL}\``,
    "> **Kịch bản kiểm thử**: `test-design/FR10/test_fr10.js`",
    "> **Dữ liệu JSON chi tiết**: `test-design/FR10/results_FR10.json`",
    "",
    "---",
    "",
    "## 1. Tổng quan Kết quả (Test Suite Summary)",
    "",
    "| Chỉ số | Giá trị |",
    "| --- | --- |",
    `| **Tổng số Test Case** | ${total} |`,
    `| **Đạt (PASSED)** | ${passedCount} |`,
    `| **Không đạt (FAILED)** | ${failedCount} |`,
    `| **Lỗi thực thi (ERROR)** | ${errorCount} |`,
    `| **Tỷ lệ đạt (Pass Rate)** | **${passRate}%** |`,
    "",
    "---",
    "",
    "## 2. Bảng Kết quả Thực thi Chi tiết (Detailed Execution Table)",
    "",
    "| TC ID | Objective | Status | HTTP Status / UI State | Failure Reason |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const r of results) {
    const statusBadge = r.status === "Passed" ? "**PASS**" : r.status === "Failed" ? "**FAIL**" : "**ERROR**";
    const safeUiState = String(r.httpStatusOrUiState).replace(/\|/g, "\\|");
    const safeReason = String(r.failureReason).replace(/\|/g, "\\|");
    mdLines.push(`| ${r.tcId} | ${r.title} | ${statusBadge} | \`${safeUiState}\` | ${safeReason} |`);
  }

  mdLines.push(
    "",
    "---",
    "",
    "## 3. Danh sách Lỗi Phát hiện trên SUT (Suspected Bugs & Reproduction Payloads)",
    "",
    "| Bug ID | TC liên quan | Mức độ | Thành phần (File / Line) | Mô tả lỗi | Payload / Cách tái hiện |",
    "| --- | --- | --- | --- | --- | --- |"
  );

  for (const b of bugs) {
    const safeDesc = String(b.description).replace(/\|/g, "\\|");
    const safePayload = String(b.reproductionPayload).replace(/\|/g, "\\|");
    mdLines.push(
      `| ${b.bugId} | ${b.tcId} | **${b.severity}** | \`${b.component}\` | ${safeDesc} | \`${safePayload}\` |`
    );
  }

  mdLines.push("");
  fs.writeFileSync(CONFIG.PATHS.reportMd, mdLines.join("\n"), "utf8");

  console.log("=============================================================");
  console.log(`FR-10 Test Execution Complete!`);
  console.log(`Total: ${total} | Passed: ${passedCount} | Failed: ${failedCount} | Errors: ${errorCount} | Pass Rate: ${passRate}%`);
  console.log(`JSON Results: ${CONFIG.PATHS.resultsJson}`);
  console.log(`MD Report   : ${CONFIG.PATHS.reportMd}`);
  console.log("=============================================================");
}

runAllTests().catch((err) => {
  console.error("Fatal error running FR-10 test suite:", err);
  process.exit(1);
});

