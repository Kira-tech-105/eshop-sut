# Báo Cáo Kiểm Thử Tự Động (Test Report) - FR-13: Dashboard

- **Phân hệ kiểm thử:** Phân hệ Mobile (`frontend-mobile`) tích hợp Bảng điều khiển Quản trị Web Admin (`frontend-admin`) và Backend API (`backend`)
- **Ngày thực thi:** 07:15:50 19/10/2026
- **Môi trường kiểm thử:** Node.js v24.11.0 | Backend API `http://localhost:3000` | SQLite
- **Tài liệu đặc tả:** [README.md](../../README.md) (Mục FR-13, FR-10, FR-12, FR-20, FR-21, SEC-02, SEC-03)
- **Tài liệu thiết kế:** [FR13_Test_Design.md](FR13_Test_Design.md)

---

## 1. Tổng quan Kết quả Thực thi (Execution Summary)

| Chỉ số | Giá trị |
| :--- | :--- |
| **Tổng số Test Cases** | **23** |
| **Số Test Case ĐẠT (PASS)** | **13** |
| **Số Test Case KHÔNG ĐẠT (FAIL)** | **10** |
| **Tỷ lệ Đạt (Pass Rate)** | **56.5%** |

---

## 2. Bảng Chi tiết Kết quả Thực thi Từng Test Case

| TC ID | Tiêu đề / Mục tiêu | Kỹ thuật | Trạng thái | HTTP Code / UI | Chi tiết / Lý do không đạt |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **TC-FR13-001** | [Dashboard Baseline] Kiểm tra Dashboard khi hệ thống chưa có đơn hàng nào (CSDL rỗng 0 đơn) | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-002** | [Mobile Flow] Người dùng tạo đơn hàng từ Mobile App -> Dashboard ghi nhận Tổng số đơn tăng 1, Doanh thu không đổi (+0 ₫) | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-003** | [Mobile Flow] Người dùng hủy đơn hàng trực tiếp trên Mobile App -> Dashboard giữ nguyên Tổng số đơn, Doanh thu không đổi (+0 ₫) | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-004** | [Mobile Flow] Đơn hàng Mobile được duyệt confirmed -> Doanh thu Dashboard vẫn không cộng (+0 ₫) | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-005** | [Mobile Flow] Đơn hàng Mobile chuyển sang shipping -> Doanh thu Dashboard vẫn không cộng (+0 ₫) | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-006** | [Mobile Flow - SUT Bug Detection] Đơn hàng Mobile được giao thành công -> Doanh thu Dashboard cộng đúng 1x total_amount (Bắt bug nhân đôi * 2) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** LỖ HỔNG LOGIC: Mã nguồn SUT (App.jsx:218) nhân đôi doanh thu 'o.total_amount * 2'. Kỳ vọng: 300,000 ₫, Thực tế SUT: 600,000 ₫ |
| **TC-FR13-007** | [Mobile Flow] Đặt hàng từ Mobile có áp dụng Mã giảm giá (Coupon FR-09) -> Doanh thu Dashboard ghi nhận đúng số tiền sau giảm giá | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Lỗi tính doanh thu sau giảm giá (do bug * 2 trong SUT). Kỳ vọng: 450,000 ₫, Thực tế SUT: 900,000 ₫ |
| **TC-FR13-008** | [Mobile Flow] Đặt hàng từ Mobile với đơn hàng 0 đồng (Coupon giảm 100%) -> Khi delivered, Doanh thu tăng 0 ₫, Tổng số đơn tăng 1 | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-009** | [Mobile Flow] Đơn hàng Mobile có giá trị dương nhỏ nhất (1 ₫) khi delivered -> Doanh thu tăng đúng 1 ₫ | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Min positive value mismatch. Kỳ vọng: 1 ₫, Thực tế SUT: 2 ₫ |
| **TC-FR13-010** | [Mobile Flow] Đơn hàng Mobile có giá trị rất lớn (500,000,000 ₫) -> Doanh thu tính toán chuẩn xác, không tràn số | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Large amount calculation mismatch. Kỳ vọng: 500,000,000 ₫, Thực tế SUT: 1,000,000,000 ₫ |
| **TC-FR13-011** | [Boundary] CSDL có nhiều đơn hàng từ Mobile nhưng không có bất kỳ đơn nào delivered | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-012** | [Boundary] CSDL có tập đơn hàng hỗn hợp nhiều trạng thái | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Mixed set calculation mismatch. Orders: 4 (exp 4). Kỳ vọng Doanh thu: 500,000 ₫, Thực tế SUT: 1,000,000 ₫ |
| **TC-FR13-013** | [Boundary] 100% đơn hàng trong hệ thống đều là delivered (N/N) | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** 100% delivered calculation mismatch. Kỳ vọng: 600,000 ₫, Thực tế SUT: 1,200,000 ₫ |
| **TC-FR13-014** | [State Machine Edge] Chặn cập nhật doanh thu khi cố tình chuyển trái phép đơn Mobile từ canceled -> delivered | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** LỖ HỔNG STATE MACHINE: Backend (server.js:550) cho phép chuyển đổi trái phép canceled -> delivered! HTTP Code: 200, Doanh thu bị tăng sai lệch: 1000000 ₫ |
| **TC-FR13-015** | [Data Robustness] Xử lý an toàn khi đơn hàng mang total_amount âm (-1 ₫) do lỗi dữ liệu | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Negative total_amount improperly subtracted revenue. Actual Rev: 400000 |
| **TC-FR13-016** | [Data Robustness] Xử lý an toàn khi đơn hàng có total_amount là null/undefined/NaN | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-017** | [Data Robustness] Đơn hàng có status sai case ('Delivered', 'DELIVERED') hoặc ngoài danh mục ('refunded') | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-018** | [Mobile Security] Người dùng thường trên Mobile (role = 'user') bị từ chối khi gọi API dữ liệu Dashboard /api/admin/orders | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** LỖ HỔNG PHÂN QUYỀN (SEC-03 / FR-12): Backend cho phép User thường trên Mobile đọc toàn bộ đơn hàng và doanh thu của shop! HTTP status trả về: 200 OK |
| **TC-FR13-019** | [Mobile Security] Khách vãng lai (Guest không Token) bị từ chối khi gọi API /api/admin/orders | EP/BVA | **PASS** | `HTTP 401` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-020** | [Mobile Scope] Tài khoản Admin đăng nhập trên Mobile App tuân thủ đúng phạm vi FR-20, không lộ Dashboard quản trị | EP/BVA | **PASS** | `HTTP 200` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-021** | [Mobile Architecture Audit] Kiểm tra mã nguồn Mobile App (frontend-mobile/App.js) không gọi endpoint quản trị | EP/BVA | **PASS** | `UI / Code Check` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-022** | [GUI Formatting FR-21 & FR-23] Định dạng tiền tệ ₫, phân cách hàng nghìn, tab active và thẻ <h1> duy nhất | EP/BVA | **PASS** | `UI / Code Check` | Xác thực hành vi đúng chuẩn đặc tả |
| **TC-FR13-023** | [Mobile E2E Multi-User] Luồng đa người dùng: Nhiều User đặt hàng từ Mobile -> Dashboard tổng hợp chính xác theo thời gian thực | EP/BVA | **FAIL** | `HTTP 200` | **Lỗi:** Multi-user calculation mismatch. Orders: 3 (exp 3). Kỳ vọng Doanh thu: 800,000 ₫, Thực tế SUT: 1,600,000 ₫ |

---

## 3. Danh sách Các Lỗ Hổng & Điểm Vi phạm Đặc tả Phát hiện được (Defect & Vulnerability Log)

Dưới đây là các điểm sai khác nghiêm trọng giữa hệ thống thực tế (SUT) và đặc tả yêu cầu trong tài liệu [README.md](../../README.md):

### Defect 1: TC-FR13-006 - [Mobile Flow - SUT Bug Detection] Đơn hàng Mobile được giao thành công -> Doanh thu Dashboard cộng đúng 1x total_amount (Bắt bug nhân đôi * 2)
- **Mức độ nghiêm trọng:** **CRITICAL (Sai lệch Doanh thu - Business Logic Bug)**
- **Vị trí mã nguồn liên quan:** `frontend-admin/src/App.jsx` (dòng 218)
- **Kết quả thực tế:** SRS Expected: 300,000 ₫, SUT Actual: 600,000 ₫ (Multiplier Bug * 2)
- **Nguyên nhân kỹ thuật:** LỖ HỔNG LOGIC: Mã nguồn SUT (App.jsx:218) nhân đôi doanh thu 'o.total_amount * 2'. Kỳ vọng: 300,000 ₫, Thực tế SUT: 600,000 ₫

### Defect 2: TC-FR13-007 - [Mobile Flow] Đặt hàng từ Mobile có áp dụng Mã giảm giá (Coupon FR-09) -> Doanh thu Dashboard ghi nhận đúng số tiền sau giảm giá
- **Mức độ nghiêm trọng:** **CRITICAL (Sai lệch Doanh thu - Business Logic Bug)**
- **Vị trí mã nguồn liên quan:** `frontend-admin/src/App.jsx` (dòng 218)
- **Kết quả thực tế:** SRS Expected: 450,000 ₫, SUT Actual: 900,000 ₫
- **Nguyên nhân kỹ thuật:** Lỗi tính doanh thu sau giảm giá (do bug * 2 trong SUT). Kỳ vọng: 450,000 ₫, Thực tế SUT: 900,000 ₫

### Defect 3: TC-FR13-009 - [Mobile Flow] Đơn hàng Mobile có giá trị dương nhỏ nhất (1 ₫) khi delivered -> Doanh thu tăng đúng 1 ₫
- **Mức độ nghiêm trọng:** **CRITICAL (Sai lệch Doanh thu - Business Logic Bug)**
- **Vị trí mã nguồn liên quan:** `frontend-admin/src/App.jsx` (dòng 218)
- **Kết quả thực tế:** SRS Expected: 1 ₫, SUT Actual: 2 ₫
- **Nguyên nhân kỹ thuật:** Min positive value mismatch. Kỳ vọng: 1 ₫, Thực tế SUT: 2 ₫

### Defect 4: TC-FR13-010 - [Mobile Flow] Đơn hàng Mobile có giá trị rất lớn (500,000,000 ₫) -> Doanh thu tính toán chuẩn xác, không tràn số
- **Mức độ nghiêm trọng:** **CRITICAL (Sai lệch Doanh thu - Business Logic Bug)**
- **Vị trí mã nguồn liên quan:** `frontend-admin/src/App.jsx` (dòng 218)
- **Kết quả thực tế:** SRS Expected: 500,000,000 ₫, SUT Actual: 1,000,000,000 ₫
- **Nguyên nhân kỹ thuật:** Large amount calculation mismatch. Kỳ vọng: 500,000,000 ₫, Thực tế SUT: 1,000,000,000 ₫

### Defect 5: TC-FR13-012 - [Boundary] CSDL có tập đơn hàng hỗn hợp nhiều trạng thái
- **Mức độ nghiêm trọng:** **CRITICAL (Sai lệch Doanh thu - Business Logic Bug)**
- **Vị trí mã nguồn liên quan:** `frontend-admin/src/App.jsx` (dòng 218)
- **Kết quả thực tế:** Total Orders: 4, SRS Expected Rev: 500,000 ₫, SUT Actual Rev: 1,000,000 ₫
- **Nguyên nhân kỹ thuật:** Mixed set calculation mismatch. Orders: 4 (exp 4). Kỳ vọng Doanh thu: 500,000 ₫, Thực tế SUT: 1,000,000 ₫

### Defect 6: TC-FR13-013 - [Boundary] 100% đơn hàng trong hệ thống đều là delivered (N/N)
- **Mức độ nghiêm trọng:** **CRITICAL (Sai lệch Doanh thu - Business Logic Bug)**
- **Vị trí mã nguồn liên quan:** `frontend-admin/src/App.jsx` (dòng 218)
- **Kết quả thực tế:** Orders: 3, SRS Expected Rev: 600,000 ₫, SUT Rev: 1,200,000 ₫
- **Nguyên nhân kỹ thuật:** 100% delivered calculation mismatch. Kỳ vọng: 600,000 ₫, Thực tế SUT: 1,200,000 ₫

### Defect 7: TC-FR13-014 - [State Machine Edge] Chặn cập nhật doanh thu khi cố tình chuyển trái phép đơn Mobile từ canceled -> delivered
- **Mức độ nghiêm trọng:** **HIGH (Vi phạm State Machine)**
- **Vị trí mã nguồn liên quan:** `backend/server.js` (dòng 550)
- **Kết quả thực tế:** HTTP Status: 200, Response: {"message":"Order status updated"}, SUT Revenue: 1000000 ₫
- **Nguyên nhân kỹ thuật:** LỖ HỔNG STATE MACHINE: Backend (server.js:550) cho phép chuyển đổi trái phép canceled -> delivered! HTTP Code: 200, Doanh thu bị tăng sai lệch: 1000000 ₫

### Defect 8: TC-FR13-015 - [Data Robustness] Xử lý an toàn khi đơn hàng mang total_amount âm (-1 ₫) do lỗi dữ liệu
- **Mức độ nghiêm trọng:** **MEDIUM**
- **Vị trí mã nguồn liên quan:** `backend/server.js`
- **Kết quả thực tế:** Revenue with negative order: 400000 ₫ (SUT: 800000 ₫)
- **Nguyên nhân kỹ thuật:** Negative total_amount improperly subtracted revenue. Actual Rev: 400000

### Defect 9: TC-FR13-018 - [Mobile Security] Người dùng thường trên Mobile (role = 'user') bị từ chối khi gọi API dữ liệu Dashboard /api/admin/orders
- **Mức độ nghiêm trọng:** **CRITICAL (Lỗ hổng phân quyền - Broken Access Control)**
- **Vị trí mã nguồn liên quan:** `backend/server.js` (dòng 510)
- **Kết quả thực tế:** HTTP Status: 200, Body length: 2 records exposed
- **Nguyên nhân kỹ thuật:** LỖ HỔNG PHÂN QUYỀN (SEC-03 / FR-12): Backend cho phép User thường trên Mobile đọc toàn bộ đơn hàng và doanh thu của shop! HTTP status trả về: 200 OK

### Defect 10: TC-FR13-023 - [Mobile E2E Multi-User] Luồng đa người dùng: Nhiều User đặt hàng từ Mobile -> Dashboard tổng hợp chính xác theo thời gian thực
- **Mức độ nghiêm trọng:** **CRITICAL (Sai lệch Doanh thu - Business Logic Bug)**
- **Vị trí mã nguồn liên quan:** `frontend-admin/src/App.jsx` (dòng 218)
- **Kết quả thực tế:** Total Orders: 3, SRS Expected Rev: 800,000 ₫, SUT Actual Rev: 1,600,000 ₫
- **Nguyên nhân kỹ thuật:** Multi-user calculation mismatch. Orders: 3 (exp 3). Kỳ vọng Doanh thu: 800,000 ₫, Thực tế SUT: 1,600,000 ₫

