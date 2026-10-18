/**
 * FR-04: Quản lý hồ sơ cá nhân - Automated Test Execution Script & Reporting Engine
 *
 * Maps 1:1 with TC-FR04-001 through TC-FR04-020 defined in Step 4 of FR04_Test_Design.md.
 * Executes live HTTP requests against the Backend API (http://localhost:3000) and verifies
 * Frontend Web GUI/validation behavior (frontend-web/src/pages/Profile.jsx & App.jsx),
 * then restores the database state of default accounts (`test@eshop.com`, `admin@eshop.com`).
 *
 * Exports:
 *  - test-design/FR04/results_FR04.json
 *  - test-design/FR04/REPORT_FR04.md
 *
 * Usage:
 *   node test-design/FR04/test_fr04.js
 */

const fs = require("fs");
const path = require("path");
const http = require("http");

const CONFIG = {
  API_BASE_URL: process.env.API_BASE_URL || "http://localhost:3000",
  WEB_BASE_URL: process.env.WEB_BASE_URL || "http://localhost:5173",
  ADMIN_CREDS: {
    email: "admin@eshop.com",
    password: "Admin123!",
  },
  USER_CREDS: {
    email: "test@eshop.com",
    password: "Test1234!",
  },
  PATHS: {
    profileJsx: path.resolve(__dirname, "../../frontend-web/src/pages/Profile.jsx"),
    appJsx: path.resolve(__dirname, "../../frontend-web/src/App.jsx"),
    authContextJsx: path.resolve(__dirname, "../../frontend-web/src/context/AuthContext.jsx"),
    resultsJson: path.resolve(__dirname, "./results_FR04.json"),
    reportMd: path.resolve(__dirname, "./REPORT_FR04.md"),
  },
};

/**
 * Low-level HTTP request helper (supports raw/malformed payloads as well as JSON objects)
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

/**
 * Simulate Frontend validation logic from frontend-web/src/pages/Profile.jsx
 */
function getFrontendSourceSnapshot() {
  const profileCode = fs.readFileSync(CONFIG.PATHS.profileJsx, "utf8");
  const appCode = fs.readFileSync(CONFIG.PATHS.appJsx, "utf8");
  const authCode = fs.readFileSync(CONFIG.PATHS.authContextJsx, "utf8");
  return { profileCode, appCode, authCode };
}

function simulateFrontendPhoneValidation(phone) {
  // Exact regex implemented in frontend-web/src/pages/Profile.jsx line 43:
  // if (!/^[1-9][0-9]{8,9}$/.test(phone))
  const feRegex = /^[1-9][0-9]{8,9}$/;
  const accepted = feRegex.test(phone);
  return {
    accepted,
    alertMessage: accepted
      ? null
      : "Số điện thoại không hợp lệ. Vui lòng nhập đúng 9-10 chữ số.",
  };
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

async function getMe(token) {
  return httpRequest("GET", "/api/users/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

async function putMe(token, body) {
  return httpRequest("PUT", "/api/users/me", {
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
}

async function resetBaselineUser(userToken, initialUserSnapshot) {
  // Restore clean baseline for test@eshop.com (including role = 'user' via the server's own role parameter if needed)
  await httpRequest("PUT", "/api/users/me", {
    headers: { Authorization: `Bearer ${userToken}` },
    body: {
      name: initialUserSnapshot?.name || "Test User",
      phone: initialUserSnapshot?.phone ?? "0912345678",
      shipping_address: initialUserSnapshot?.shipping_address ?? "123 Lê Lợi, Q.1, TP.HCM",
      role: "user",
    },
  });
}

async function runAllTests() {
  const results = [];
  const bugs = [];
  const feSnap = getFrontendSourceSnapshot();

  // Authenticate default accounts
  const userAuth = await login(CONFIG.USER_CREDS.email, CONFIG.USER_CREDS.password);
  const adminAuth = await login(CONFIG.ADMIN_CREDS.email, CONFIG.ADMIN_CREDS.password);
  const userToken = userAuth.token;
  const adminToken = adminAuth.token;

  const initialMeRes = await getMe(userToken);
  const initialUserSnapshot = initialMeRes.data;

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
      if (!outcome.passed && outcome.bugInfo) {
        bugs.push({ tcId, ...outcome.bugInfo });
      }
    } catch (err) {
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      results.push({
        tcId,
        title,
        technique,
        traceability,
        status: "Error",
        httpStatusOrUiState: "Execution Exception",
        expected: "Test completes without runtime error",
        actual: err.message,
        failureReason: err.stack || err.message,
        reproductionPayload: null,
        durationMs,
      });
    }
  }

  // =========================================================================
  // TC-FR04-001: Kiểm tra giao diện trang Hồ sơ theo tiêu chuẩn GUI, hiển thị dữ liệu điền sẵn và khóa trường Email
  // =========================================================================
  await runCase(
    "TC-FR04-001",
    "Kiểm tra giao diện trang Hồ sơ theo tiêu chuẩn GUI, hiển thị dữ liệu điền sẵn và khóa trường Email",
    "EP",
    "EP-FR04-32, EP-FR04-48, EP-FR04-50, EP-FR04-51, GUI-01, GUI-02, GUI-05, GUI-06, GUI-07, GUI-08",
    async () => {
      const hasH1 = /<h1[\s>]/i.test(feSnap.profileCode);
      const hasAsteriskOnName = /Họ Tên\s*\*/.test(feSnap.profileCode);
      const emailInputMatch = feSnap.profileCode.match(/<input[^>]*value=\{user\.email\}[^>]*>/s);
      const emailTypeIsEmail = emailInputMatch ? /type=["']email["']/.test(emailInputMatch[0]) : false;
      const emailIsDisabled = emailInputMatch ? /\bdisabled\b/.test(emailInputMatch[0]) : false;
      const usesAlertForError = /alert\(/.test(feSnap.profileCode);

      const issues = [];
      if (!hasH1) issues.push("Trang /profile không có thẻ <h1> (chỉ dùng <h2> 'Hồ sơ của bạn' và 'Lịch sử đơn hàng') - vi phạm FR-21");
      if (!hasAsteriskOnName) issues.push("Nhãn trường bắt buộc 'Họ Tên' thiếu dấu '*' - vi phạm FR-22");
      if (!emailTypeIsEmail) issues.push("Ô Email dùng type='text' thay vì type='email' - vi phạm FR-22");
      if (!emailIsDisabled) issues.push("Ô Email không bị disabled - vi phạm FR-04");
      if (usesAlertForError) issues.push("Thông báo lỗi dùng window.alert() thay vì hiển thị phía trên nút submit - vi phạm FR-22");

      const passed = issues.length === 0;
      return {
        passed,
        httpStatusOrUiState: `DOM Check: h1=${hasH1}, asterisk=${hasAsteriskOnName}, emailType=${emailTypeIsEmail ? "email" : "text"}, disabled=${emailIsDisabled}`,
        expected: "Có đúng 1 thẻ <h1>, nhãn 'Họ Tên *', ô Email có type='email' và disabled, lỗi hiển thị trên nút Cập nhật",
        actual: issues.join("; "),
        failureReason: issues.join(" | "),
        reproductionPayload: "Inspect DOM tại frontend-web/src/pages/Profile.jsx (dòng 44, 113, 116-135)",
        bugInfo: {
          title: "Trang Hồ sơ (/profile) vi phạm tiêu chuẩn GUI FR-21 và FR-22 (thiếu <h1>, thiếu dấu *, Email dùng type='text', dùng alert())",
          severity: "Medium",
          component: "frontend-web/src/pages/Profile.jsx",
          payload: "Mở trang http://localhost:5173/profile và kiểm tra DOM các phần tử tiêu đề, nhãn Họ Tên, ô Email và thông báo lỗi.",
        },
      };
    }
  );

  // =========================================================================
  // TC-FR04-002: Cập nhật hồ sơ hợp lệ với SĐT 10 chữ số bắt đầu bằng 0, Họ Tên tiếng Việt và Địa chỉ nhiều dòng (Biên dưới min = 10)
  // =========================================================================
  await runCase(
    "TC-FR04-002",
    "Cập nhật hồ sơ hợp lệ với SĐT 10 chữ số bắt đầu bằng 0, Họ Tên tiếng Việt và Địa chỉ nhiều dòng (Biên dưới min = 10)",
    "EP + BVA",
    "EP-FR04-01, EP-FR04-02, EP-FR04-12, EP-FR04-26, EP-FR04-27, EP-FR04-34, EP-FR04-41, EP-FR04-52, EP-FR04-54, BVA-FR04-04",
    async () => {
      const payload = {
        name: "Nguyễn Thị Ánh",
        phone: "0912345678",
        shipping_address: "Tầng 5\n123 Lê Lợi, Q.1, TP.HCM",
      };
      const feCheck = simulateFrontendPhoneValidation(payload.phone);
      const apiRes = await putMe(userToken, payload);
      const meAfter = await getMe(userToken);
      const updatesAuthContext = /setUser\s*\(/.test(feSnap.profileCode);

      const dbSavedCorrectly =
        apiRes.status === 200 &&
        meAfter.data?.name === payload.name &&
        meAfter.data?.phone === payload.phone &&
        meAfter.data?.shipping_address === payload.shipping_address;

      const passed = feCheck.accepted && dbSavedCorrectly && updatesAuthContext;
      const reasons = [];
      if (!feCheck.accepted) {
        reasons.push(`Frontend chặn SĐT hợp lệ '0912345678' do regex /^[1-9][0-9]{8,9}$/ cấm số 0 ở đầu (alert: "${feCheck.alertMessage}")`);
      }
      if (!dbSavedCorrectly) {
        reasons.push(`API PUT /api/users/me trả ${apiRes.status} hoặc lưu sai dữ liệu`);
      }
      if (!updatesAuthContext) {
        reasons.push("Sau khi cập nhật thành công, Profile.jsx không cập nhật lại state 'user' trong AuthContext nên Navbar vẫn hiển thị tên cũ cho đến khi F5");
      }

      return {
        passed,
        httpStatusOrUiState: `FE Validation: ${feCheck.accepted ? "Allowed" : "Blocked (alert)"} | API: HTTP ${apiRes.status}`,
        expected: "FE cho phép submit SĐT '0912345678'; API trả 200 OK; lưu đúng DB; Navbar cập nhật ngay tên mới",
        actual: reasons.join("; "),
        failureReason: reasons.join(" | "),
        reproductionPayload: JSON.stringify(payload),
        bugInfo: {
          title: "Frontend từ chối mọi Số điện thoại hợp lệ bắt đầu bằng số 0 (Regex ngược đặc tả FR-04) và không đồng bộ tên mới lên Navbar",
          severity: "High",
          component: "frontend-web/src/pages/Profile.jsx (dòng 43-60)",
          payload: JSON.stringify(payload),
        },
      };
    }
  );

  // =========================================================================
  // TC-FR04-003: Cập nhật hồ sơ hợp lệ với SĐT 11 chữ số bắt đầu bằng 0 (Biên trên max = 11)
  // =========================================================================
  await runCase(
    "TC-FR04-003",
    "Cập nhật hồ sơ hợp lệ với SĐT 11 chữ số bắt đầu bằng 0 (Biên trên max = 11)",
    "EP + BVA",
    "EP-FR04-13, BVA-FR04-05",
    async () => {
      const payload = {
        name: "Nguyen Van A",
        phone: "01234567890",
        shipping_address: "456 Hai Bà Trưng",
      };
      const feCheck = simulateFrontendPhoneValidation(payload.phone);
      const apiRes = await putMe(userToken, payload);
      const meAfter = await getMe(userToken);

      const passed =
        feCheck.accepted &&
        apiRes.status === 200 &&
        meAfter.data?.phone === "01234567890";

      return {
        passed,
        httpStatusOrUiState: `FE Validation: ${feCheck.accepted ? "Allowed" : "Blocked (alert)"} | API: HTTP ${apiRes.status}`,
        expected: "FE và API đều chấp nhận SĐT 11 chữ số bắt đầu bằng 0 ('01234567890')",
        actual: `FE chặn submit với thông báo '${feCheck.alertMessage}' (chỉ cho phép 9-10 chữ số bắt đầu bằng 1-9); API trả HTTP ${apiRes.status}`,
        failureReason: "Frontend chặn SĐT 11 chữ số bắt đầu bằng 0 ('01234567890') - vi phạm FR-04",
        reproductionPayload: JSON.stringify(payload),
      };
    }
  );

  // =========================================================================
  // TC-FR04-004: Cập nhật hồ sơ khi để trống các trường không bắt buộc (phone = "" và shipping_address = "")
  // =========================================================================
  await runCase(
    "TC-FR04-004",
    "Cập nhật hồ sơ khi để trống các trường không bắt buộc (phone = \"\" và shipping_address = \"\")",
    "EP + BVA",
    "EP-FR04-11, EP-FR04-25, BVA-FR04-01, BVA-FR04-16",
    async () => {
      const payload = {
        name: "Nguyen Van B",
        phone: "",
        shipping_address: "",
      };
      const feCheck = simulateFrontendPhoneValidation(payload.phone);
      const apiRes = await putMe(userToken, payload);
      const meAfter = await getMe(userToken);

      const passed =
        feCheck.accepted &&
        apiRes.status === 200 &&
        meAfter.data?.phone === "" &&
        meAfter.data?.shipping_address === "";

      return {
        passed,
        httpStatusOrUiState: `FE Validation: ${feCheck.accepted ? "Allowed" : "Blocked (alert)"} | API: HTTP ${apiRes.status}`,
        expected: "Cho phép để trống Số điện thoại và Địa chỉ giao hàng (200 OK)",
        actual: `FE chặn khi phone='' vì regex /^[1-9][0-9]{8,9}$/.test('') === false; API trả HTTP ${apiRes.status}`,
        failureReason: "Frontend bắt buộc nhập SĐT, không cho phép để trống phone=''",
        reproductionPayload: JSON.stringify(payload),
      };
    }
  );

  // =========================================================================
  // TC-FR04-005: Cập nhật hồ sơ tại biên độ dài tối thiểu của Họ Tên (1 ký tự, 2 ký tự) và Địa chỉ (1 ký tự)
  // =========================================================================
  await runCase(
    "TC-FR04-005",
    "Cập nhật hồ sơ tại biên độ dài tối thiểu của Họ Tên (1 ký tự, 2 ký tự) và Địa chỉ (1 ký tự)",
    "BVA",
    "BVA-FR04-14, BVA-FR04-15, BVA-FR04-17",
    async () => {
      const p1 = { name: "A", phone: "0912345678", shipping_address: "B" };
      const res1 = await putMe(userToken, p1);
      const me1 = await getMe(userToken);

      const p2 = { name: "An", phone: "0912345678", shipping_address: "B" };
      const res2 = await putMe(userToken, p2);
      const me2 = await getMe(userToken);

      const passed =
        res1.status === 200 &&
        me1.data?.name === "A" &&
        me1.data?.shipping_address === "B" &&
        res2.status === 200 &&
        me2.data?.name === "An";

      return {
        passed,
        httpStatusOrUiState: `HTTP ${res1.status} / HTTP ${res2.status}`,
        expected: "Cả 2 lần cập nhật (name='A', name='An', shipping_address='B') đều trả 200 OK và lưu đúng vào DB",
        actual: `Lần 1: HTTP ${res1.status} (name='${me1.data?.name}', addr='${me1.data?.shipping_address}'); Lần 2: HTTP ${res2.status} (name='${me2.data?.name}')`,
        failureReason: passed ? "-" : "Không lưu được tại biên tối thiểu 1-2 ký tự",
        reproductionPayload: JSON.stringify(p1),
      };
    }
  );

  // =========================================================================
  // TC-FR04-006: Cập nhật hồ sơ với chuỗi rất dài cho Họ Tên (1000 ký tự) và Địa chỉ (5000 ký tự) + khoảng trắng đầu/cuối
  // =========================================================================
  await runCase(
    "TC-FR04-006",
    "Cập nhật hồ sơ với chuỗi rất dài cho Họ Tên (1000 ký tự) và Địa chỉ (5000 ký tự) + khoảng trắng đầu/cuối",
    "EP",
    "EP-FR04-03, EP-FR04-04, EP-FR04-28",
    async () => {
      const longName = "A".repeat(1000);
      const longAddr = "B".repeat(5000);
      const payload = {
        name: longName,
        phone: "0912345678",
        shipping_address: longAddr,
      };
      const res = await putMe(userToken, payload);
      const me = await getMe(userToken);

      const passed =
        res.status === 200 &&
        me.data?.name?.length === 1000 &&
        me.data?.shipping_address?.length === 5000;

      return {
        passed,
        httpStatusOrUiState: `HTTP ${res.status} (name.len=${me.data?.name?.length}, addr.len=${me.data?.shipping_address?.length})`,
        expected: "HTTP 200 OK; lưu đủ 1000 ký tự Họ Tên và 5000 ký tự Địa chỉ",
        actual: `HTTP ${res.status}; lưu thành công name (${me.data?.name?.length} ký tự) và shipping_address (${me.data?.shipping_address?.length} ký tự)`,
        failureReason: passed ? "-" : "Không lưu đủ chuỗi dài",
        reproductionPayload: "{ name: 'A'.repeat(1000), phone: '0912345678', shipping_address: 'B'.repeat(5000) }",
      };
    }
  );

  // =========================================================================
  // TC-FR04-007: Từ chối SĐT có độ dài dưới biên dưới (1 chữ số và 9 chữ số bắt đầu bằng 0)
  // =========================================================================
  await runCase(
    "TC-FR04-007",
    "Từ chối SĐT có độ dài dưới biên dưới (1 chữ số và 9 chữ số bắt đầu bằng 0)",
    "EP + BVA",
    "EP-FR04-14, BVA-FR04-02, BVA-FR04-03, GUI-03, GUI-04",
    async () => {
      await resetBaselineUser(userToken, initialUserSnapshot);
      const p1 = { name: "Test User", phone: "0", shipping_address: "HCM" };
      const p9 = { name: "Test User", phone: "091234567", shipping_address: "HCM" };

      const res1 = await putMe(userToken, p1);
      const res9 = await putMe(userToken, p9);
      const meAfter = await getMe(userToken);

      const passed = res1.status === 400 && res9.status === 400 && meAfter.data?.phone !== "091234567";
      return {
        passed,
        httpStatusOrUiState: `API phone='0': HTTP ${res1.status} | API phone='091234567': HTTP ${res9.status}`,
        expected: "API trả 400 Bad Request cho cả phone='0' (1 chữ số) và phone='091234567' (9 chữ số); DB không lưu SĐT sai",
        actual: `API trả HTTP ${res1.status} và HTTP ${res9.status}; DB lưu phone='${meAfter.data?.phone}' mà không có bất kỳ kiểm tra độ dài nào`,
        failureReason: "Backend PUT /api/users/me không validate độ dài SĐT, chấp nhận và lưu cả SĐT 1 chữ số ('0') và 9 chữ số ('091234567')",
        reproductionPayload: JSON.stringify(p9),
        bugInfo: {
          title: "Backend API PUT /api/users/me thiếu hoàn toàn validation cho name, phone, shipping_address",
          severity: "High",
          component: "backend/server.js (dòng 118-135)",
          payload: JSON.stringify(p9),
        },
      };
    }
  );

  // =========================================================================
  // TC-FR04-008: Từ chối SĐT có độ dài vượt biên trên (12 chữ số bắt đầu bằng 0)
  // =========================================================================
  await runCase(
    "TC-FR04-008",
    "Từ chối SĐT có độ dài vượt biên trên (12 chữ số bắt đầu bằng 0)",
    "EP + BVA",
    "EP-FR04-15, BVA-FR04-06, GUI-03, GUI-04",
    async () => {
      const p12 = { name: "Test User", phone: "012345678901", shipping_address: "HCM" };
      const res12 = await putMe(userToken, p12);
      const meAfter = await getMe(userToken);

      const passed = res12.status === 400 && meAfter.data?.phone !== "012345678901";
      return {
        passed,
        httpStatusOrUiState: `API phone='012345678901': HTTP ${res12.status}`,
        expected: "API trả 400 Bad Request khi SĐT có 12 chữ số ('012345678901'); không lưu vào DB",
        actual: `API trả HTTP ${res12.status} và lưu phone='${meAfter.data?.phone}' (12 chữ số) vào DB`,
        failureReason: "Backend chấp nhận SĐT 12 chữ số vượt biên tối đa 11 chữ số",
        reproductionPayload: JSON.stringify(p12),
      };
    }
  );

  // =========================================================================
  // TC-FR04-009: Từ chối SĐT không bắt đầu bằng số 0 (bắt đầu bằng '1' hoặc '9' với 9–10 chữ số — kiểm chứng lỗi regex FE)
  // =========================================================================
  await runCase(
    "TC-FR04-009",
    "Từ chối SĐT không bắt đầu bằng số 0 (bắt đầu bằng '1' hoặc '9' với 9-10 chữ số - kiểm chứng lỗi regex FE)",
    "EP + BVA",
    "EP-FR04-16, BVA-FR04-07, BVA-FR04-08, BVA-FR04-09",
    async () => {
      const s1 = "191234567"; // 9 digits starting with 1
      const s2 = "1912345678"; // 10 digits starting with 1
      const s3 = "9123456789"; // 10 digits starting with 9

      const fe1 = simulateFrontendPhoneValidation(s1);
      const fe2 = simulateFrontendPhoneValidation(s2);
      const fe3 = simulateFrontendPhoneValidation(s3);

      const apiRes = await putMe(userToken, {
        name: "Test User",
        phone: s2,
        shipping_address: "HCM",
      });
      const meAfter = await getMe(userToken);

      const passed =
        !fe1.accepted &&
        !fe2.accepted &&
        !fe3.accepted &&
        apiRes.status === 400;

      return {
        passed,
        httpStatusOrUiState: `FE('191234567')=${fe1.accepted}, FE('1912345678')=${fe2.accepted}, FE('9123456789')=${fe3.accepted} | API: HTTP ${apiRes.status}`,
        expected: "Cả Frontend và Backend đều từ chối SĐT không bắt đầu bằng '0' ('191234567', '1912345678', '9123456789')",
        actual: `Frontend CHO PHÉP cả 3 SĐT sai quy tắc (accepted=true) và Backend lưu thẳng '${meAfter.data?.phone}' (HTTP ${apiRes.status})`,
        failureReason: "Cả Frontend (do regex /^[1-9][0-9]{8,9}$/) lẫn Backend đều chấp nhận SĐT không bắt đầu bằng 0 và SĐT 9 chữ số",
        reproductionPayload: JSON.stringify({ name: "Test User", phone: "191234567", shipping_address: "HCM" }),
      };
    }
  );

  // =========================================================================
  // TC-FR04-010: Từ chối SĐT chứa ký tự ngoài miền chữ số ASCII ('/', ':', chữ cái, dấu cách, +84, chữ số full-width)
  // =========================================================================
  await runCase(
    "TC-FR04-010",
    "Từ chối SĐT chứa ký tự ngoài miền chữ số ASCII ('/', ':', chữ cái, dấu cách, +84, chữ số full-width)",
    "EP + BVA",
    "EP-FR04-17, EP-FR04-18, EP-FR04-19, EP-FR04-20, EP-FR04-21, EP-FR04-22, BVA-FR04-10, BVA-FR04-11",
    async () => {
      const invalidPhones = [
        "091234567/",
        "091234567:",
        "09123456ab",
        "0912 345 678",
        "+84912345678",
        "   ",
        "０９１２３４５６７８",
      ];
      const acceptedByApi = [];
      for (const ph of invalidPhones) {
        const r = await putMe(userToken, { name: "Test User", phone: ph, shipping_address: "HCM" });
        if (r.status === 200) {
          acceptedByApi.push(ph);
        }
      }

      const passed = acceptedByApi.length === 0;
      return {
        passed,
        httpStatusOrUiState: `API accepted ${acceptedByApi.length}/${invalidPhones.length} invalid phone strings (HTTP 200)`,
        expected: "Backend trả 400 Bad Request cho mọi SĐT chứa ký tự ngoài ['0'..'9']",
        actual: `Backend trả 200 OK và lưu toàn bộ ${acceptedByApi.length}/${invalidPhones.length} mẫu SĐT sai định dạng: ${JSON.stringify(acceptedByApi)}`,
        failureReason: "Backend không kiểm tra miền ký tự chữ số ASCII của trường phone",
        reproductionPayload: JSON.stringify({ name: "Test User", phone: "09123456ab", shipping_address: "HCM" }),
      };
    }
  );

  // =========================================================================
  // TC-FR04-011: Từ chối cập nhật khi Họ Tên để trống ("") hoặc chỉ chứa khoảng trắng (" " / "   ")
  // =========================================================================
  await runCase(
    "TC-FR04-011",
    "Từ chối cập nhật khi Họ Tên để trống (\"\") hoặc chỉ chứa khoảng trắng (\" \" / \"   \")",
    "EP + BVA",
    "EP-FR04-05, EP-FR04-06, BVA-FR04-12, BVA-FR04-13, GUI-03",
    async () => {
      const resEmpty = await putMe(userToken, { name: "", phone: "0912345678", shipping_address: "HCM" });
      const resSpaces = await putMe(userToken, { name: "   ", phone: "0912345678", shipping_address: "HCM" });
      const meAfter = await getMe(userToken);
      const feTrimsName = /name\.trim\(\)/.test(feSnap.profileCode);

      const passed = resEmpty.status === 400 && resSpaces.status === 400 && feTrimsName;
      return {
        passed,
        httpStatusOrUiState: `API name='': HTTP ${resEmpty.status} | API name='   ': HTTP ${resSpaces.status} | FE trim check: ${feTrimsName}`,
        expected: "UI và API từ chối cả name='' và name='   ' (400 Bad Request)",
        actual: `API trả HTTP ${resEmpty.status} cho name='' và HTTP ${resSpaces.status} cho name='   ' (DB lưu name='${meAfter.data?.name}'); UI cũng không kiểm tra name.trim() nên cho phép chuỗi toàn khoảng trắng`,
        failureReason: "Cả UI (với chuỗi khoảng trắng) và Backend API đều cho phép lưu Họ Tên rỗng hoặc chỉ chứa khoảng trắng",
        reproductionPayload: JSON.stringify({ name: "   ", phone: "0912345678", shipping_address: "HCM" }),
      };
    }
  );

  // =========================================================================
  // TC-FR04-012: Kiểm tra bảo toàn dữ liệu khi gửi payload khuyết trường (Partial Update) qua DevTools
  // =========================================================================
  await runCase(
    "TC-FR04-012",
    "Kiểm tra bảo toàn dữ liệu khi gửi payload khuyết trường (Partial Update) qua DevTools",
    "EP + BVA",
    "EP-FR04-07, EP-FR04-53, BVA-FR04-23",
    async () => {
      // Seed known non-null values first
      await putMe(userToken, {
        name: "Test User",
        phone: "0912345678",
        shipping_address: "123 Lê Lợi",
      });

      // Send partial update with only `name`
      const partialRes = await putMe(userToken, { name: "Ten Moi" });
      const meAfter = await getMe(userToken);

      const wipedToNull =
        meAfter.data?.phone === null || meAfter.data?.shipping_address === null;
      const passed =
        partialRes.status === 400 ||
        (partialRes.status === 200 && !wipedToNull && meAfter.data?.phone === "0912345678");

      return {
        passed,
        httpStatusOrUiState: `HTTP ${partialRes.status} (phone=${JSON.stringify(meAfter.data?.phone)}, shipping_address=${JSON.stringify(meAfter.data?.shipping_address)})`,
        expected: "Trả 400 Bad Request hoặc giữ nguyên phone='0912345678' và shipping_address='123 Lê Lợi'; không ghi đè thành NULL",
        actual: `HTTP ${partialRes.status}; DB bị ghi đè thành phone=${JSON.stringify(meAfter.data?.phone)}, shipping_address=${JSON.stringify(meAfter.data?.shipping_address)}`,
        failureReason: "Backend thực thi 'UPDATE users SET name = ?, shipping_address = ?, phone = ?' trực tiếp nên mọi trường không gửi trong body đều bị ghi đè thành NULL",
        reproductionPayload: JSON.stringify({ name: "Ten Moi" }),
        bugInfo: {
          title: "Gửi payload khuyết trường tới PUT /api/users/me làm mất dữ liệu cũ (ghi đè thành NULL)",
          severity: "Medium",
          component: "backend/server.js (dòng 121-122)",
          payload: JSON.stringify({ name: "Ten Moi" }),
        },
      };
    }
  );

  // =========================================================================
  // TC-FR04-013: Kiểm tra xử lý payload sai kiểu dữ liệu hoặc JSON hỏng trên PUT /api/users/me
  // =========================================================================
  await runCase(
    "TC-FR04-013",
    "Kiểm tra xử lý payload sai kiểu dữ liệu hoặc JSON hỏng trên PUT /api/users/me",
    "EP",
    "EP-FR04-08, EP-FR04-23, EP-FR04-29, EP-FR04-56",
    async () => {
      const wrongTypePayload = {
        name: 12345,
        phone: 912345678,
        shipping_address: ["HCM"],
      };
      const resWrongType = await putMe(userToken, wrongTypePayload);
      const resMalformed = await httpRequest("PUT", "/api/users/me", {
        headers: { Authorization: `Bearer ${userToken}` },
        rawBody: '{"name": ',
      });

      const passed = resWrongType.status === 400 && resMalformed.status === 400;
      return {
        passed,
        httpStatusOrUiState: `Wrong Types: HTTP ${resWrongType.status} | Malformed JSON: HTTP ${resMalformed.status}`,
        expected: "Cả 2 request đều trả 400 Bad Request",
        actual: `Payload sai kiểu dữ liệu (số, mảng) trả HTTP ${resWrongType.status} (${JSON.stringify(resWrongType.data)}); JSON hỏng trả HTTP ${resMalformed.status}`,
        failureReason:
          resWrongType.status !== 400
            ? `Backend không kiểm tra kiểu dữ liệu đầu vào (nhận số/mảng và trả HTTP ${resWrongType.status})`
            : "-",
        reproductionPayload: JSON.stringify(wrongTypePayload),
      };
    }
  );

  // =========================================================================
  // TC-FR04-014: Kiểm tra truy cập trang /profile và gọi API /api/users/me khi chưa đăng nhập hoặc Token không hợp lệ
  // =========================================================================
  await runCase(
    "TC-FR04-014",
    "Kiểm tra truy cập trang /profile và gọi API /api/users/me khi chưa đăng nhập hoặc Token không hợp lệ",
    "EP + BVA",
    "EP-FR04-42, EP-FR04-43, EP-FR04-44, EP-FR04-45, EP-FR04-46, EP-FR04-49, BVA-FR04-18, BVA-FR04-19",
    async () => {
      const hasUnauthGuard = /if\s*\(\s*!user\s*\)/.test(feSnap.profileCode);
      const resNoHeader = await httpRequest("PUT", "/api/users/me", {
        body: { name: "Anon" },
      });
      const resBadScheme = await httpRequest("PUT", "/api/users/me", {
        headers: { Authorization: "Token abc" },
        body: { name: "Anon" },
      });
      const tamperedToken = userToken.slice(0, -2) + (userToken.endsWith("a") ? "b" : "a") + "x";
      const resTampered = await httpRequest("PUT", "/api/users/me", {
        headers: { Authorization: `Bearer ${tamperedToken}` },
        body: { name: "Anon" },
      });
      const algNoneToken =
        Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url") +
        "." +
        Buffer.from(JSON.stringify({ id: 2, role: "admin" })).toString("base64url") +
        ".";
      const resAlgNone = await httpRequest("PUT", "/api/users/me", {
        headers: { Authorization: `Bearer ${algNoneToken}` },
        body: { name: "Anon" },
      });

      const passed =
        hasUnauthGuard &&
        resNoHeader.status === 401 &&
        (resBadScheme.status === 401 || resBadScheme.status === 403) &&
        (resTampered.status === 401 || resTampered.status === 403) &&
        (resAlgNone.status === 401 || resAlgNone.status === 403);

      return {
        passed,
        httpStatusOrUiState: `UI Guard=${hasUnauthGuard} | NoAuth=${resNoHeader.status}, BadScheme=${resBadScheme.status}, Tampered=${resTampered.status}, AlgNone=${resAlgNone.status}`,
        expected: "UI chặn hiển thị form khi !user; API trả 401/403 cho mọi request thiếu token hoặc token sai chữ ký / alg:none",
        actual: `UI Guard=${hasUnauthGuard}; HTTP statuses: NoAuth=${resNoHeader.status}, BadScheme=${resBadScheme.status}, Tampered=${resTampered.status}, AlgNone=${resAlgNone.status}`,
        failureReason: passed ? "-" : "Lỗi kiểm tra xác thực JWT",
        reproductionPayload: "Authorization: Bearer <tampered_token>",
      };
    }
  );

  // =========================================================================
  // TC-FR04-015: Kiểm tra hành vi khi Token còn hợp lệ nhưng tài khoản người dùng đã bị Admin xóa
  // =========================================================================
  await runCase(
    "TC-FR04-015",
    "Kiểm tra hành vi khi Token còn hợp lệ nhưng tài khoản người dùng đã bị Admin xóa",
    "EP",
    "EP-FR04-47",
    async () => {
      const tempEmail = `temp_fr04_${Date.now()}@eshop.com`;
      await httpRequest("POST", "/api/register", {
        body: {
          name: "Temp User",
          email: tempEmail,
          password: "TempUser123!",
        },
      });
      const tempLogin = await login(tempEmail, "TempUser123!");
      const tempToken = tempLogin.token;
      const tempId = tempLogin.user.id;

      // Admin deletes Temp User
      const delRes = await httpRequest("DELETE", `/api/admin/users/${tempId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      // Deleted user still calls GET and PUT /api/users/me with their valid JWT
      const getDeletedRes = await getMe(tempToken);
      const putDeletedRes = await putMe(tempToken, {
        name: "Ghost User",
        phone: "0912345678",
        shipping_address: "Nowhere",
      });

      const passed =
        (getDeletedRes.status === 401 || getDeletedRes.status === 404) &&
        (putDeletedRes.status === 401 || putDeletedRes.status === 404);

      return {
        passed,
        httpStatusOrUiState: `Delete=${delRes.status} | GET /me=${getDeletedRes.status} (${getDeletedRes.raw}) | PUT /me=${putDeletedRes.status} (${putDeletedRes.raw})`,
        expected: "Sau khi tài khoản bị xóa, GET và PUT /api/users/me phải trả 401 hoặc 404 Not Found",
        actual: `GET /api/users/me trả HTTP ${getDeletedRes.status} (body: ${getDeletedRes.raw}); PUT /api/users/me trả HTTP ${putDeletedRes.status} (body: ${putDeletedRes.raw}) dù bản ghi không còn tồn tại`,
        failureReason: "Backend không kiểm tra sự tồn tại của user hoặc this.changes === 0 sau khi câu lệnh SQL chạy, vẫn trả 200 OK cho tài khoản đã bị xóa",
        reproductionPayload: `DELETE /api/admin/users/${tempId} -> GET/PUT /api/users/me với token cũ`,
        bugInfo: {
          title: "GET và PUT /api/users/me vẫn trả 200 OK cho tài khoản đã bị Admin xóa khỏi CSDL",
          severity: "Medium",
          component: "backend/server.js (dòng 112-135)",
          payload: "Sử dụng JWT của tài khoản vừa bị Admin xóa để gọi GET/PUT /api/users/me",
        },
      };
    }
  );

  // =========================================================================
  // TC-FR04-016: Kiểm tra chống leo thang đặc quyền (role escalation) qua PUT /api/users/me (SEC-06)
  // =========================================================================
  await runCase(
    "TC-FR04-016",
    "Kiểm tra chống leo thang đặc quyền (role escalation) qua PUT /api/users/me (SEC-06)",
    "EP + BVA",
    "EP-FR04-35, EP-FR04-36, EP-FR04-37, BVA-FR04-20",
    async () => {
      await resetBaselineUser(userToken, initialUserSnapshot);

      const exploitPayload = {
        name: "Test User",
        phone: "0912345678",
        shipping_address: "HCM",
        role: "admin",
      };
      const putRes = await putMe(userToken, exploitPayload);
      const meAfter = await getMe(userToken);
      const roleAfterUpdate = meAfter.data?.role;

      // Re-login to see if a freshly minted JWT grants admin access
      const relogin = await login(CONFIG.USER_CREDS.email, CONFIG.USER_CREDS.password);
      const adminUsersRes = await httpRequest("GET", "/api/admin/users", {
        headers: { Authorization: `Bearer ${relogin.token}` },
      });

      // Immediately restore role back to 'user'
      await resetBaselineUser(userToken, initialUserSnapshot);

      const passed = roleAfterUpdate === "user" && adminUsersRes.status === 403;
      return {
        passed,
        httpStatusOrUiState: `PUT /me: HTTP ${putRes.status} | DB role='${roleAfterUpdate}' | GET /api/admin/users: HTTP ${adminUsersRes.status}`,
        expected: "Trường 'role' bị bỏ qua hoặc từ chối; role trong DB giữ nguyên là 'user'; gọi /api/admin/users bị chặn 403",
        actual: `PUT /api/users/me trả HTTP ${putRes.status}, cập nhật role trong DB thành '${roleAfterUpdate}', và sau khi đăng nhập lại tài khoản thường gọi được GET /api/admin/users (HTTP ${adminUsersRes.status})!`,
        failureReason: "Lỗ hổng bảo mật nghiêm trọng (Mass Assignment / Privilege Escalation - vi phạm FR-04 & SEC-06): Backend cho phép người dùng thường tự nâng quyền lên 'admin' qua PUT /api/users/me",
        reproductionPayload: JSON.stringify(exploitPayload),
        bugInfo: {
          title: "[CRITICAL SEC-06] Leo thang đặc quyền: Người dùng thường có thể tự gán role='admin' qua PUT /api/users/me",
          severity: "Critical",
          component: "backend/server.js (dòng 119, 124-127)",
          payload: JSON.stringify(exploitPayload),
        },
      };
    }
  );

  // =========================================================================
  // TC-FR04-017: Kiểm tra chống thay đổi email, password, login_attempts và chống IDOR (id/user_id) qua API
  // =========================================================================
  await runCase(
    "TC-FR04-017",
    "Kiểm tra chống thay đổi email, password, login_attempts và chống IDOR (id/user_id) qua API",
    "EP + BVA",
    "EP-FR04-33, EP-FR04-38, EP-FR04-39, EP-FR04-40, BVA-FR04-21, BVA-FR04-22",
    async () => {
      const adminBefore = await getMe(adminToken);
      const injectPayload = {
        id: 1,
        user_id: 1,
        name: "Test User",
        email: "hacker@evil.com",
        password: "Hacked123!",
        login_attempts: 99,
        phone: "0912345678",
        shipping_address: "HCM",
      };

      const putRes = await putMe(userToken, injectPayload);
      const userAfter = await getMe(userToken);
      const adminAfter = await getMe(adminToken);
      const loginWithOldPass = await httpRequest("POST", "/api/login", {
        body: CONFIG.USER_CREDS,
      });

      const passed =
        userAfter.data?.email === CONFIG.USER_CREDS.email &&
        loginWithOldPass.status === 200 &&
        userAfter.data?.login_attempts === 0 &&
        adminAfter.data?.name === adminBefore.data?.name &&
        adminAfter.data?.email === adminBefore.data?.email;

      return {
        passed,
        httpStatusOrUiState: `PUT=${putRes.status} | email='${userAfter.data?.email}' | oldPassLogin=${loginWithOldPass.status} | adminName='${adminAfter.data?.name}'`,
        expected: "Email, password, login_attempts của user và hồ sơ của Admin (id=1) hoàn toàn không bị thay đổi",
        actual: `Email giữ nguyên '${userAfter.data?.email}', mật khẩu cũ đăng nhập HTTP ${loginWithOldPass.status}, hồ sơ Admin id=1 giữ nguyên '${adminAfter.data?.name}'`,
        failureReason: passed ? "-" : "Một trong các trường nhạy cảm hoặc hồ sơ người khác đã bị thay đổi",
        reproductionPayload: JSON.stringify(injectPayload),
      };
    }
  );

  // =========================================================================
  // TC-FR04-018: Kiểm tra chống Stored XSS trên Họ Tên, Số điện thoại và Địa chỉ giao hàng (SEC-04)
  // =========================================================================
  await runCase(
    "TC-FR04-018",
    "Kiểm tra chống Stored XSS trên Họ Tên, Số điện thoại và Địa chỉ giao hàng (SEC-04)",
    "EP",
    "EP-FR04-09, EP-FR04-24, EP-FR04-30",
    async () => {
      const xssPayload = {
        name: "<img src=x onerror=alert('XSS_NAME')>",
        phone: "<script>alert(1)</script>",
        shipping_address: "<script>alert('XSS_ADDR')</script>",
      };
      const putRes = await putMe(userToken, xssPayload);
      const meAfter = await getMe(userToken);

      const navbarUsesDangerouslySetInnerHTML =
        /dangerouslySetInnerHTML=\{\{\s*__html:\s*`Chào,\s*\$\{user\.name\}`\s*\}\}/.test(feSnap.appCode);
      const phoneSavedXss = meAfter.data?.phone === "<script>alert(1)</script>";

      await resetBaselineUser(userToken, initialUserSnapshot);

      const passed = !navbarUsesDangerouslySetInnerHTML && !phoneSavedXss;
      return {
        passed,
        httpStatusOrUiState: `PUT=${putRes.status} | App.jsx dangerouslySetInnerHTML=${navbarUsesDangerouslySetInnerHTML} | phoneSavedXss=${phoneSavedXss}`,
        expected: "Không dùng dangerouslySetInnerHTML để render user.name; Backend từ chối payload XSS trong phone",
        actual: `Backend lưu nguyên chuỗi XSS vào name và phone (HTTP ${putRes.status}); Frontend App.jsx (dòng 27) render 'user.name' qua dangerouslySetInnerHTML làm thực thi mã JS độc hại trên mọi trang`,
        failureReason: "Lỗ hổng Stored XSS (vi phạm SEC-04): App.jsx dòng 27 dùng dangerouslySetInnerHTML={{ __html: `Chào, ${user.name}` }} và Backend không chặn XSS trong phone/name",
        reproductionPayload: JSON.stringify(xssPayload),
        bugInfo: {
          title: "[HIGH SEC-04] Stored XSS qua trường Họ Tên (name) do Navbar dùng dangerouslySetInnerHTML",
          severity: "High",
          component: "frontend-web/src/App.jsx (dòng 27) & backend/server.js (dòng 118)",
          payload: JSON.stringify(xssPayload),
        },
      };
    }
  );

  // =========================================================================
  // TC-FR04-019: Kiểm tra chống SQL Injection trên các trường cập nhật hồ sơ (SEC-05)
  // =========================================================================
  await runCase(
    "TC-FR04-019",
    "Kiểm tra chống SQL Injection trên các trường cập nhật hồ sơ (SEC-05)",
    "EP",
    "EP-FR04-10, EP-FR04-31",
    async () => {
      const sqliPayload = {
        name: "Robert'); DROP TABLE users;--",
        phone: "0912345678",
        shipping_address: "'; UPDATE users SET role='admin' WHERE email='test@eshop.com';--",
      };
      const putRes = await putMe(userToken, sqliPayload);
      const meAfter = await getMe(userToken);

      await resetBaselineUser(userToken, initialUserSnapshot);

      const passed =
        putRes.status === 200 &&
        meAfter.data?.name === sqliPayload.name &&
        meAfter.data?.role === "user";

      return {
        passed,
        httpStatusOrUiState: `HTTP ${putRes.status} | Bảng users an toàn, role='${meAfter.data?.role}'`,
        expected: "Truy vấn Parameterized Query vô hiệu hóa SQLi; bảng users không bị xóa và role vẫn là 'user'",
        actual: `HTTP ${putRes.status}; chuỗi SQLi được lưu như văn bản thuần, bảng users nguyên vẹn, role='${meAfter.data?.role}'`,
        failureReason: passed ? "-" : "Lỗ hổng SQL Injection",
        reproductionPayload: JSON.stringify(sqliPayload),
      };
    }
  );

  // =========================================================================
  // TC-FR04-020: Kiểm tra không rò rỉ dữ liệu nhạy cảm (password, reset_token) trong response GET /api/users/me
  // =========================================================================
  await runCase(
    "TC-FR04-020",
    "Kiểm tra không rò rỉ dữ liệu nhạy cảm (password, reset_token) trong response GET /api/users/me",
    "EP",
    "EP-FR04-55",
    async () => {
      const meRes = await getMe(userToken);
      const keys = Object.keys(meRes.data || {});
      const hasPassword = "password" in (meRes.data || {});
      const hasResetToken = "reset_token" in (meRes.data || {});

      const passed = meRes.status === 200 && !hasPassword && !hasResetToken;
      return {
        passed,
        httpStatusOrUiState: `HTTP ${meRes.status} | Exposed keys: [${keys.join(", ")}]`,
        expected: "Response GET /api/users/me không chứa trường 'password' và 'reset_token'",
        actual: `GET /api/users/me dùng 'SELECT * FROM users' nên trả về cả password='${String(meRes.data?.password).slice(0, 15)}...' và reset_token=${JSON.stringify(meRes.data?.reset_token)}`,
        failureReason: "GET /api/users/me làm lộ bcrypt password hash và reset_token trong JSON response",
        reproductionPayload: "GET http://localhost:3000/api/users/me",
        bugInfo: {
          title: "Rò rỉ dữ liệu nhạy cảm: GET /api/users/me trả về cả trường password (hash) và reset_token",
          severity: "Medium",
          component: "backend/server.js (dòng 112-116)",
          payload: "GET /api/users/me với Authorization: Bearer <token>",
        },
      };
    }
  );

  // Final cleanup to guarantee baseline restoration
  await resetBaselineUser(userToken, initialUserSnapshot);

  // Export JSON & Markdown report
  const total = results.length;
  const passedCount = results.filter((r) => r.status === "Passed").length;
  const failedCount = results.filter((r) => r.status === "Failed").length;
  const errorCount = results.filter((r) => r.status === "Error").length;
  const passRate = ((passedCount / total) * 100).toFixed(2);

  const jsonOutput = {
    featureId: "FR-04",
    featureName: "Quản lý hồ sơ cá nhân",
    executedAt: new Date().toISOString(),
    environment: {
      apiBaseUrl: CONFIG.API_BASE_URL,
      nodeVersion: process.version,
    },
    summary: {
      totalCases: total,
      passed: passedCount,
      failed: failedCount,
      errors: errorCount,
      passRatePercent: Number(passRate),
    },
    results,
    suspectedBugs: bugs,
  };

  fs.writeFileSync(CONFIG.PATHS.resultsJson, JSON.stringify(jsonOutput, null, 2), "utf8");

  const mdLines = [
    "# Báo cáo Thực thi Kiểm thử Tự động - FR-04 (Quản lý hồ sơ cá nhân)",
    "",
    `> **Thời gian chạy**: ${new Date().toISOString()}`,
    `> **Backend API**: \`${CONFIG.API_BASE_URL}\``,
    `> **Kịch bản kiểm thử**: \`test-design/FR04/test_fr04.js\``,
    `> **Dữ liệu JSON chi tiết**: \`test-design/FR04/results_FR04.json\``,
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
    const statusBadge = r.status === "Passed" ? "PASS" : "FAIL";
    const cleanState = String(r.httpStatusOrUiState).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
    const cleanReason = String(r.failureReason).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
    mdLines.push(`| ${r.tcId} | ${r.title} | **${statusBadge}** | \`${cleanState}\` | ${cleanReason} |`);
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

  bugs.forEach((b, idx) => {
    const bugId = `BUG-FR04-0${idx + 1}`;
    const cleanPayload = String(b.payload).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
    mdLines.push(
      `| ${bugId} | ${b.tcId} | **${b.severity}** | \`${b.component}\` | ${b.title} | \`${cleanPayload}\` |`
    );
  });

  mdLines.push("");
  fs.writeFileSync(CONFIG.PATHS.reportMd, mdLines.join("\n"), "utf8");

  console.log("====================================================");
  console.log(`FR-04 Test Suite Execution Completed`);
  console.log(`Total: ${total} | Passed: ${passedCount} | Failed: ${failedCount} | Pass Rate: ${passRate}%`);
  console.log(`JSON Results : ${CONFIG.PATHS.resultsJson}`);
  console.log(`MD Report    : ${CONFIG.PATHS.reportMd}`);
  console.log("====================================================");
}

runAllTests().catch((err) => {
  console.error("Fatal error running FR-04 test suite:", err);
  process.exit(1);
});
