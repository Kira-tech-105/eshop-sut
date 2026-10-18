# Báo cáo Thực thi Kiểm thử Tự động - FR-04 (Quản lý hồ sơ cá nhân)

> **Thời gian chạy**: 2026-10-18T04:59:31.556Z
> **Backend API**: `http://localhost:3000`
> **Kịch bản kiểm thử**: `test-design/FR04/test_fr04.js`
> **Dữ liệu JSON chi tiết**: `test-design/FR04/results_FR04.json`

---

## 1. Tổng quan Kết quả (Test Suite Summary)

| Chỉ số | Giá trị |
| --- | --- |
| **Tổng số Test Case** | 20 |
| **Đạt (PASSED)** | 5 |
| **Không đạt (FAILED)** | 15 |
| **Lỗi thực thi (ERROR)** | 0 |
| **Tỷ lệ đạt (Pass Rate)** | **25.00%** |

---

## 2. Bảng Kết quả Thực thi Chi tiết (Detailed Execution Table)

| TC ID | Objective | Status | HTTP Status / UI State | Failure Reason |
| --- | --- | --- | --- | --- |
| TC-FR04-001 | Kiểm tra giao diện trang Hồ sơ theo tiêu chuẩn GUI, hiển thị dữ liệu điền sẵn và khóa trường Email | **FAIL** | `DOM Check: h1=false, asterisk=false, emailType=text, disabled=true` | Trang /profile không có thẻ `<h1>` (chỉ dùng `<h2>` 'Hồ sơ của bạn' và 'Lịch sử đơn hàng') - vi phạm FR-21 \| Nhãn trường bắt buộc 'Họ Tên' thiếu dấu '*' - vi phạm FR-22 \| Ô Email dùng type='text' thay vì type='email' - vi phạm FR-22 \| Thông báo lỗi dùng window.alert() thay vì hiển thị phía trên nút submit - vi phạm FR-22 |
| TC-FR04-002 | Cập nhật hồ sơ hợp lệ với SĐT 10 chữ số bắt đầu bằng 0, Họ Tên tiếng Việt và Địa chỉ nhiều dòng (Biên dưới min = 10) | **FAIL** | `FE Validation: Blocked (alert) \| API: HTTP 200` | Frontend chặn SĐT hợp lệ '0912345678' do regex /^[1-9][0-9]{8,9}$/ cấm số 0 ở đầu (alert: "Số điện thoại không hợp lệ. Vui lòng nhập đúng 9-10 chữ số.") \| Sau khi cập nhật thành công, Profile.jsx không cập nhật lại state 'user' trong AuthContext nên Navbar vẫn hiển thị tên cũ cho đến khi F5 |
| TC-FR04-003 | Cập nhật hồ sơ hợp lệ với SĐT 11 chữ số bắt đầu bằng 0 (Biên trên max = 11) | **FAIL** | `FE Validation: Blocked (alert) \| API: HTTP 200` | Frontend chặn SĐT 11 chữ số bắt đầu bằng 0 ('01234567890') - vi phạm FR-04 |
| TC-FR04-004 | Cập nhật hồ sơ khi để trống các trường không bắt buộc (phone = "" và shipping_address = "") | **FAIL** | `FE Validation: Blocked (alert) \| API: HTTP 200` | Frontend bắt buộc nhập SĐT, không cho phép để trống phone='' |
| TC-FR04-005 | Cập nhật hồ sơ tại biên độ dài tối thiểu của Họ Tên (1 ký tự, 2 ký tự) và Địa chỉ (1 ký tự) | **PASS** | `HTTP 200 / HTTP 200` | - |
| TC-FR04-006 | Cập nhật hồ sơ với chuỗi rất dài cho Họ Tên (1000 ký tự) và Địa chỉ (5000 ký tự) + khoảng trắng đầu/cuối | **PASS** | `HTTP 200 (name.len=1000, addr.len=5000)` | - |
| TC-FR04-007 | Từ chối SĐT có độ dài dưới biên dưới (1 chữ số và 9 chữ số bắt đầu bằng 0) | **FAIL** | `API phone='0': HTTP 200 \| API phone='091234567': HTTP 200` | Backend PUT /api/users/me không validate độ dài SĐT, chấp nhận và lưu cả SĐT 1 chữ số ('0') và 9 chữ số ('091234567') |
| TC-FR04-008 | Từ chối SĐT có độ dài vượt biên trên (12 chữ số bắt đầu bằng 0) | **FAIL** | `API phone='012345678901': HTTP 200` | Backend chấp nhận SĐT 12 chữ số vượt biên tối đa 11 chữ số |
| TC-FR04-009 | Từ chối SĐT không bắt đầu bằng số 0 (bắt đầu bằng '1' hoặc '9' với 9-10 chữ số - kiểm chứng lỗi regex FE) | **FAIL** | `FE('191234567')=true, FE('1912345678')=true, FE('9123456789')=true \| API: HTTP 200` | Cả Frontend (do regex /^[1-9][0-9]{8,9}$/) lẫn Backend đều chấp nhận SĐT không bắt đầu bằng 0 và SĐT 9 chữ số |
| TC-FR04-010 | Từ chối SĐT chứa ký tự ngoài miền chữ số ASCII ('/', ':', chữ cái, dấu cách, +84, chữ số full-width) | **FAIL** | `API accepted 7/7 invalid phone strings (HTTP 200)` | Backend không kiểm tra miền ký tự chữ số ASCII của trường phone |
| TC-FR04-011 | Từ chối cập nhật khi Họ Tên để trống ("") hoặc chỉ chứa khoảng trắng (" " / "   ") | **FAIL** | `API name='': HTTP 200 \| API name='   ': HTTP 200 \| FE trim check: false` | Cả UI (với chuỗi khoảng trắng) và Backend API đều cho phép lưu Họ Tên rỗng hoặc chỉ chứa khoảng trắng |
| TC-FR04-012 | Kiểm tra bảo toàn dữ liệu khi gửi payload khuyết trường (Partial Update) qua DevTools | **FAIL** | `HTTP 200 (phone=null, shipping_address=null)` | Backend thực thi 'UPDATE users SET name = ?, shipping_address = ?, phone = ?' trực tiếp nên mọi trường không gửi trong body đều bị ghi đè thành NULL |
| TC-FR04-013 | Kiểm tra xử lý payload sai kiểu dữ liệu hoặc JSON hỏng trên PUT /api/users/me | **FAIL** | `Wrong Types: HTTP 200 \| Malformed JSON: HTTP 400` | Backend không kiểm tra kiểu dữ liệu đầu vào (nhận số/mảng và trả HTTP 200) |
| TC-FR04-014 | Kiểm tra truy cập trang /profile và gọi API /api/users/me khi chưa đăng nhập hoặc Token không hợp lệ | **PASS** | `UI Guard=true \| NoAuth=401, BadScheme=403, Tampered=403, AlgNone=403` | - |
| TC-FR04-015 | Kiểm tra hành vi khi Token còn hợp lệ nhưng tài khoản người dùng đã bị Admin xóa | **FAIL** | `Delete=200 \| GET /me=200 () \| PUT /me=200 ({"message":"Profile updated"})` | Backend không kiểm tra sự tồn tại của user hoặc this.changes === 0 sau khi câu lệnh SQL chạy, vẫn trả 200 OK cho tài khoản đã bị xóa |
| TC-FR04-016 | Kiểm tra chống leo thang đặc quyền (role escalation) qua PUT /api/users/me (SEC-06) | **FAIL** | `PUT /me: HTTP 200 \| DB role='admin' \| GET /api/admin/users: HTTP 200` | Lỗ hổng bảo mật nghiêm trọng (Mass Assignment / Privilege Escalation - vi phạm FR-04 & SEC-06): Backend cho phép người dùng thường tự nâng quyền lên 'admin' qua PUT /api/users/me |
| TC-FR04-017 | Kiểm tra chống thay đổi email, password, login_attempts và chống IDOR (id/user_id) qua API | **PASS** | `PUT=200 \| email='test@eshop.com' \| oldPassLogin=200 \| adminName='Admin User'` | - |
| TC-FR04-018 | Kiểm tra chống Stored XSS trên Họ Tên, Số điện thoại và Địa chỉ giao hàng (SEC-04) | **FAIL** | `PUT=200 \| App.jsx dangerouslySetInnerHTML=true \| phoneSavedXss=true` | Lỗ hổng Stored XSS (vi phạm SEC-04): App.jsx dòng 27 dùng dangerouslySetInnerHTML={{ __html: `Chào, ${user.name}` }} và Backend không chặn XSS trong phone/name |
| TC-FR04-019 | Kiểm tra chống SQL Injection trên các trường cập nhật hồ sơ (SEC-05) | **PASS** | `HTTP 200 \| Bảng users an toàn, role='user'` | - |
| TC-FR04-020 | Kiểm tra không rò rỉ dữ liệu nhạy cảm (password, reset_token) trong response GET /api/users/me | **FAIL** | `HTTP 200 \| Exposed keys: [id, name, email, password, role, login_attempts, locked_until, reset_token, shipping_address, phone]` | GET /api/users/me làm lộ bcrypt password hash và reset_token trong JSON response |

---

## 3. Danh sách Lỗi Phát hiện trên SUT (Suspected Bugs & Reproduction Payloads)

| Bug ID | TC liên quan | Mức độ | Thành phần (File / Line) | Mô tả lỗi | Payload / Cách tái hiện |
| --- | --- | --- | --- | --- | --- |
| BUG-FR04-01 | TC-FR04-001 | **Medium** | `frontend-web/src/pages/Profile.jsx` | Trang Hồ sơ (/profile) vi phạm tiêu chuẩn GUI FR-21 và FR-22 (thiếu  `<h1>`, thiếu dấu *, Email dùng type='text', dùng alert()) | `Mở trang http://localhost:5173/profile và kiểm tra DOM các phần tử tiêu đề, nhãn Họ Tên, ô Email và thông báo lỗi.` |
| BUG-FR04-02 | TC-FR04-002 | **High** | `frontend-web/src/pages/Profile.jsx (dòng 43-60)` | Frontend từ chối mọi Số điện thoại hợp lệ bắt đầu bằng số 0 (Regex ngược đặc tả FR-04) và không đồng bộ tên mới lên Navbar | `{"name":"Nguyễn Thị Ánh","phone":"0912345678","shipping_address":"Tầng 5\n123 Lê Lợi, Q.1, TP.HCM"}` |
| BUG-FR04-03 | TC-FR04-007 | **High** | `backend/server.js (dòng 118-135)` | Backend API PUT /api/users/me thiếu hoàn toàn validation cho name, phone, shipping_address | `{"name":"Test User","phone":"091234567","shipping_address":"HCM"}` |
| BUG-FR04-04 | TC-FR04-012 | **Medium** | `backend/server.js (dòng 121-122)` | Gửi payload khuyết trường tới PUT /api/users/me làm mất dữ liệu cũ (ghi đè thành NULL) | `{"name":"Ten Moi"}` |
| BUG-FR04-05 | TC-FR04-015 | **Medium** | `backend/server.js (dòng 112-135)` | GET và PUT /api/users/me vẫn trả 200 OK cho tài khoản đã bị Admin xóa khỏi CSDL | `Sử dụng JWT của tài khoản vừa bị Admin xóa để gọi GET/PUT /api/users/me` |
| BUG-FR04-06 | TC-FR04-016 | **Critical** | `backend/server.js (dòng 119, 124-127)` | [CRITICAL SEC-06] Leo thang đặc quyền: Người dùng thường có thể tự gán role='admin' qua PUT /api/users/me | `{"name":"Test User","phone":"0912345678","shipping_address":"HCM","role":"admin"}` |
| BUG-FR04-07 | TC-FR04-018 | **High** | `frontend-web/src/App.jsx (dòng 27) & backend/server.js (dòng 118)` | [HIGH SEC-04] Stored XSS qua trường Họ Tên (name) do Navbar dùng dangerouslySetInnerHTML | `{"name":"<img src=x onerror=alert('XSS_NAME')>","phone":"<script>alert(1)</script>","shipping_address":"<script>alert('XSS_ADDR')</script>"}` |
| BUG-FR04-08 | TC-FR04-020 | **Medium** | `backend/server.js (dòng 112-116)` | Rò rỉ dữ liệu nhạy cảm: GET /api/users/me trả về cả trường password (hash) và reset_token | `GET /api/users/me với Authorization: Bearer <token>` |
