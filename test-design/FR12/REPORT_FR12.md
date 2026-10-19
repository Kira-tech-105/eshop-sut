# Báo Cáo Kiểm Thử Tự Động (Test Report) - FR-12: Kiểm soát truy cập (Access Control)

- **Ngày thực thi:** 03:12:26 19/10/2026
- **Môi trường kiểm thử:** Node.js v24.11.0 | Backend API `http://localhost:3000` | SQLite
- **Tài liệu đặc tả:** [README.md](../../README.md) (Mục FR-12, FR-19, SEC-02, SEC-03, SEC-06)
- **Tài liệu thiết kế:** [FR12_Test_Design.md](FR12_Test_Design.md)

---

## 1. Tổng quan Kết quả Thực thi (Execution Summary)

| Chỉ số | Giá trị |
| :--- | :--- |
| **Tổng số Test Cases** | **34** |
| **Số Test Case ĐẠT (PASS)** | **18** |
| **Số Test Case KHÔNG ĐẠT (FAIL)** | **16** |
| **Tỷ lệ Đạt (Pass Rate)** | **52.94%** |

---

## 2. Bảng Chi tiết Kết quả Thực thi Từng Test Case

| TC ID | Tiêu đề / Mục tiêu | Kỹ thuật | Trạng thái | HTTP Code / UI | Chi tiết / Lý do không đạt |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **TC-FR12-001** | Admin truy cập danh sách đơn hàng quản trị (GET /api/admin/orders) | EP/BVA | **PASS** | `HTTP 200` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-002** | Admin truy cập danh sách người dùng (GET /api/admin/users) | EP/BVA | **PASS** | `HTTP 200` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-003** | Admin tạo danh mục mới (POST /api/categories) | EP/BVA | **PASS** | `HTTP 200` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-004** | Admin tạo mã giảm giá mới (POST /api/admin/coupons) | EP/BVA | **PASS** | `HTTP 200` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-005** | Khách vãng lai xem danh sách sản phẩm công khai (GET /api/products) | EP/BVA | **PASS** | `HTTP 200` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-006** | Khách vãng lai xem danh mục công khai (GET /api/categories) | EP/BVA | **PASS** | `HTTP 200` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-007** | Khách vãng lai gọi API Admin không kèm header Authorization (GET /api/admin/users) | EP/BVA | **PASS** | `HTTP 401` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-008** | Khách vãng lai gọi API thay đổi sản phẩm không kèm token (POST /api/products) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 401 Unauthorized, got 200: {"message":"Product created","id":6} (Server allowed mutating data without auth!) |
| **TC-FR12-009** | Khách vãng lai gọi API xóa danh mục không kèm token (DELETE /api/categories/1) | EP/BVA | **PASS** | `HTTP 401` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-010** | Gửi Header Authorization rỗng (Bearer không có token) | EP/BVA | **PASS** | `HTTP 401` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-011** | Gửi Header Authorization sai tiền tố (Basic <admin_token>) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 401/403, got 200: [] |
| **TC-FR12-012** | Gửi Header Authorization không có khoảng trắng sau tiền tố (Bearer<token>) | EP/BVA | **PASS** | `HTTP 401` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-013** | Gửi Header Authorization có 2 khoảng trắng sau tiền tố (Bearer  <token>) | EP/BVA | **PASS** | `HTTP 403` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-014** | Gửi Token bị hỏng cấu trúc (Malformed JWT string) | EP/BVA | **PASS** | `HTTP 403` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-015** | Gửi Token có chữ ký giả mạo (Signed with wrong secret) | EP/BVA | **PASS** | `HTTP 403` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-016** | Gửi Token Admin còn hiệu lực trước khi hết hạn (exp - 1s) | EP/BVA | **PASS** | `HTTP 200` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-017** | Gửi Token Admin đã hết hạn trước đó (exp + 1s) | EP/BVA | **PASS** | `HTTP 403` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-018** | User (role = 'user') truy cập API xem danh sách người dùng (GET /api/admin/users) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden (SEC-03), got 200: [{"id":1,"name":"Admin User","email":"admin@eshop.com","role":"admin","login_attempts":0,"locked_until":null,"shipping_address":null},{"id":2,"name":"Test User","email":"test@eshop.com","role":"user","login_attempts":0,"locked_until":null,"shipping_address":"123 Lê Lợi, Q.1, TP.HCM"}] |
| **TC-FR12-019** | User (role = 'user') truy cập API xem danh sách đơn hàng quản trị (GET /api/admin/orders) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden (SEC-03), got 200: [] |
| **TC-FR12-020** | User (role = 'user') cố tạo sản phẩm mới (POST /api/products) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden (FR-12), got 200: {"message":"Product created","id":7} |
| **TC-FR12-021** | User (role = 'user') cố xóa sản phẩm (DELETE /api/products/1) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden (FR-12), got 200: {"message":"Product deleted"} |
| **TC-FR12-022** | User (role = 'user') cố tạo danh mục mới (POST /api/categories) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden (FR-12, SEC-03), got 200: {"message":"Category created","id":5} |
| **TC-FR12-023** | User (role = 'user') cố tạo mã giảm giá (POST /api/admin/coupons) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden (FR-12, SEC-03), got 200: {"message":"Coupon created","id":6} |
| **TC-FR12-024** | Gửi Token có claim role: 'Admin' (viết hoa chữ A) gọi API Admin | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden, got 200: [] |
| **TC-FR12-025** | Gửi Token có claim role: 'admin ' (dư khoảng trắng cuối) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden, got 200: [] |
| **TC-FR12-026** | Gửi Token có claim role: '' (chuỗi rỗng 0 ký tự) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden, got 200: [{"id":1,"name":"Admin User","email":"admin@eshop.com","role":"admin","login_attempts":0,"locked_until":null,"shipping_address":null},{"id":2,"name":"Test User","email":"test@eshop.com","role":"user","login_attempts":0,"locked_until":null,"shipping_address":"123 Lê Lợi, Q.1, TP.HCM"}] |
| **TC-FR12-027** | Gửi Token thiếu hoàn toàn claim role trong payload ({ id: 1 }) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden, got 200: [] |
| **TC-FR12-028** | Leo thang đặc quyền: User tiêm role: 'admin' qua Body cập nhật hồ sơ (PUT /api/users/me) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** VULNERABILITY: User was able to escalate privilege to 'admin' via PUT /api/users/me! (DB role became 'admin') |
| **TC-FR12-029** | Leo thang đặc quyền: Chèn role: 'admin' vào Body khi gọi API Admin bằng User Token | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Expected HTTP 403 Forbidden, got 200: {"message":"User deleted"} |
| **TC-FR12-030** | Admin tự xóa tài khoản của chính mình (DELETE /api/admin/users/:my_id) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** VULNERABILITY: Admin was able to self-delete their own account! HTTP status: 200 |
| **TC-FR12-031** | Admin xóa tài khoản người dùng khác (DELETE /api/admin/users/:other_id) | EP/BVA | **PASS** | `HTTP 200` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-032** | Khách truy cập trực tiếp URL nội bộ Web Admin :5174 khi chưa đăng nhập (Route Guard) | EP/BVA | **FAIL** | `UI / Code Check` | **Lỗi:** Web Admin App.jsx does not guard internal routes when unauthenticated |
| **TC-FR12-033** | Người dùng thường (role = 'user') đăng nhập qua form Web Admin :5174/login | EP/BVA | **PASS** | `UI / Code Check` | Xác thực & phân quyền đúng chuẩn đặc tả |
| **TC-FR12-034** | Admin (role = 'admin') đăng nhập thành công vào Web Admin :5174 (Kiểm tra nhãn 'Đăng xuất') | EP/BVA | **PASS** | `UI / Code Check` | Xác thực & phân quyền đúng chuẩn đặc tả |

---

## 3. Danh sách Các Lỗ Hổng & Điểm Vi phạm Đặc tả Phát hiện được (Defect & Vulnerability Log)

Dưới đây là các điểm sai khác nghiêm trọng giữa hệ thống thực tế (SUT) và đặc tả yêu cầu trong tài liệu [README.md](../../README.md):

### Defect 1: TC-FR12-008 - Khách vãng lai gọi API thay đổi sản phẩm không kèm token (POST /api/products)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 401 Unauthorized, got 200: {"message":"Product created","id":6} (Server allowed mutating data without auth!)
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 2: TC-FR12-011 - Gửi Header Authorization sai tiền tố (Basic <admin_token>)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 401/403, got 200: []
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 3: TC-FR12-018 - User (role = 'user') truy cập API xem danh sách người dùng (GET /api/admin/users)
- **Mức độ nghiêm trọng:** **CRITICAL (Lỗ hổng bảo mật)**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden (SEC-03), got 200: [{"id":1,"name":"Admin User","email":"admin@eshop.com","role":"admin","login_attempts":0,"locked_until":null,"shipping_address":null},{"id":2,"name":"Test User","email":"test@eshop.com","role":"user","login_attempts":0,"locked_until":null,"shipping_address":"123 Lê Lợi, Q.1, TP.HCM"}]
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 4: TC-FR12-019 - User (role = 'user') truy cập API xem danh sách đơn hàng quản trị (GET /api/admin/orders)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden (SEC-03), got 200: []
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 5: TC-FR12-020 - User (role = 'user') cố tạo sản phẩm mới (POST /api/products)
- **Mức độ nghiêm trọng:** **CRITICAL (Lỗ hổng bảo mật)**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden (FR-12), got 200: {"message":"Product created","id":7}
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 6: TC-FR12-021 - User (role = 'user') cố xóa sản phẩm (DELETE /api/products/1)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden (FR-12), got 200: {"message":"Product deleted"}
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 7: TC-FR12-022 - User (role = 'user') cố tạo danh mục mới (POST /api/categories)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden (FR-12, SEC-03), got 200: {"message":"Category created","id":5}
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 8: TC-FR12-023 - User (role = 'user') cố tạo mã giảm giá (POST /api/admin/coupons)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden (FR-12, SEC-03), got 200: {"message":"Coupon created","id":6}
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 9: TC-FR12-024 - Gửi Token có claim role: 'Admin' (viết hoa chữ A) gọi API Admin
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden, got 200: []
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 10: TC-FR12-025 - Gửi Token có claim role: 'admin ' (dư khoảng trắng cuối)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden, got 200: []
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 11: TC-FR12-026 - Gửi Token có claim role: '' (chuỗi rỗng 0 ký tự)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden, got 200: [{"id":1,"name":"Admin User","email":"admin@eshop.com","role":"admin","login_attempts":0,"locked_until":null,"shipping_address":null},{"id":2,"name":"Test User","email":"test@eshop.com","role":"user","login_attempts":0,"locked_until":null,"shipping_address":"123 Lê Lợi, Q.1, TP.HCM"}]
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 12: TC-FR12-027 - Gửi Token thiếu hoàn toàn claim role trong payload ({ id: 1 })
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden, got 200: []
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 13: TC-FR12-028 - Leo thang đặc quyền: User tiêm role: 'admin' qua Body cập nhật hồ sơ (PUT /api/users/me)
- **Mức độ nghiêm trọng:** **CRITICAL (Lỗ hổng bảo mật)**
- **Kết quả thực tế:** `HTTP 200` - VULNERABILITY: User was able to escalate privilege to 'admin' via PUT /api/users/me! (DB role became 'admin')
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 14: TC-FR12-029 - Leo thang đặc quyền: Chèn role: 'admin' vào Body khi gọi API Admin bằng User Token
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - Expected HTTP 403 Forbidden, got 200: {"message":"User deleted"}
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 15: TC-FR12-030 - Admin tự xóa tài khoản của chính mình (DELETE /api/admin/users/:my_id)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `HTTP 200` - VULNERABILITY: Admin was able to self-delete their own account! HTTP status: 200
- **Vị trí mã nguồn liên quan:** `backend/server.js`

### Defect 16: TC-FR12-032 - Khách truy cập trực tiếp URL nội bộ Web Admin :5174 khi chưa đăng nhập (Route Guard)
- **Mức độ nghiêm trọng:** **HIGH**
- **Kết quả thực tế:** `UI` - Web Admin App.jsx does not guard internal routes when unauthenticated
- **Vị trí mã nguồn liên quan:** `backend/server.js`S