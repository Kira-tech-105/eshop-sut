# Báo cáo Thực thi Kiểm thử Tự động - FR-10 (Trạng thái Đơn hàng - Order State Machine)

> **Thời gian chạy**: 2026-10-18T06:14:50.069Z
> **Backend API**: `http://localhost:3000`
> **Kịch bản kiểm thử**: `test-design/FR10/test_fr10.js`
> **Dữ liệu JSON chi tiết**: `test-design/FR10/results_FR10.json`

---

## 1. Tổng quan Kết quả (Test Suite Summary)

| Chỉ số | Giá trị |
| --- | --- |
| **Tổng số Test Case** | 25 |
| **Đạt (PASSED)** | 19 |
| **Không đạt (FAILED)** | 6 |
| **Lỗi thực thi (ERROR)** | 0 |
| **Tỷ lệ đạt (Pass Rate)** | **76.00%** |

---

## 2. Bảng Kết quả Thực thi Chi tiết (Detailed Execution Table)

| TC ID | Objective | Status | HTTP Status / UI State | Failure Reason |
| --- | --- | --- | --- | --- |
| TC-FR10-001 | Admin xác nhận đơn hàng mới (pending -> confirmed) | **PASS** | `HTTP 200 (DB status='confirmed')` | - |
| TC-FR10-002 | Admin chuyển đơn hàng đã xác nhận sang đang giao (confirmed -> shipping) | **PASS** | `HTTP 200 (DB status='shipping')` | - |
| TC-FR10-003 | Admin hoàn tất đơn hàng đang giao (shipping -> delivered) và kiểm tra ghi nhận doanh thu Dashboard | **FAIL** | `API: HTTP 200 (status='delivered') \| Dashboard Revenue Delta: +600000 (Expected: +300000)` | API Transition: OK \| Dashboard FR-13 Revenue calculation added +600000 instead of +300000 because frontend-admin/src/App.jsx line 218 multiplies delivered order total_amount by 2 |
| TC-FR10-004 | User (chủ đơn hàng) tự hủy đơn hàng ở trạng thái khởi tạo (pending -> canceled) | **PASS** | `HTTP 200 (DB status='canceled')` | - |
| TC-FR10-005 | User (chủ đơn hàng) tự hủy đơn hàng tại điểm biên hợp lệ cuối cùng (confirmed -> canceled) | **PASS** | `HTTP 200 (DB status='canceled')` | - |
| TC-FR10-006 | Admin hủy đơn hàng khi đơn đang ở pending và confirmed | **PASS** | `pending->canceled: HTTP 200 (canceled) \| confirmed->canceled: HTTP 200 (canceled)` | - |
| TC-FR10-007 | Chặn User tự hủy đơn hàng ngay khi đơn vừa chạm biên shipping (shipping -> canceled) | **FAIL** | `HTTP 200 (DB status='canceled')` | Backend PUT /api/orders/:id/cancel allowed User to cancel an order in 'shipping' status (returned HTTP 200 and changed status to 'canceled') - violates FR-10 |
| TC-FR10-008 | Xác minh hành vi khi Admin hủy đơn hàng đang ở trạng thái shipping (shipping -> canceled) | **PASS** | `HTTP 400 (DB status='shipping')` | - |
| TC-FR10-009 | Chặn chuyển trạng thái nhảy cóc từ pending bỏ qua confirmed (pending -> shipping & pending -> delivered) | **PASS** | `pending->shipping: HTTP 400 \| pending->delivered: HTTP 400 (DB='pending')` | - |
| TC-FR10-010 | Chặn chuyển trạng thái nhảy cóc từ confirmed thẳng sang delivered (confirmed -> delivered) | **PASS** | `HTTP 400 (DB status='confirmed')` | - |
| TC-FR10-011 | Chặn chuyển lùi trạng thái từ confirmed về pending (confirmed -> pending) | **PASS** | `HTTP 400 (DB status='confirmed')` | - |
| TC-FR10-012 | Chặn chuyển lùi trạng thái từ shipping về confirmed hoặc pending | **PASS** | `shipping->confirmed: HTTP 400 \| shipping->pending: HTTP 400 (DB='shipping')` | - |
| TC-FR10-013 | Chặn mọi chuyển đổi từ trạng thái kết thúc delivered (delivered -> canceled / shipping / confirmed / pending) | **PASS** | `Admin[canceled=400, shipping=400, confirmed=400, pending=400] \| User[cancel=400] (DB='delivered')` | - |
| TC-FR10-014 | Chặn mọi chuyển đổi từ trạng thái kết thúc canceled (canceled -> pending / confirmed / shipping / delivered) | **FAIL** | `canceled->[pending=400, confirmed=400, shipping=400, delivered=200] (DB='delivered')` | Final state violation (FR-10): Backend server.js line 550 explicitly allows 'if (currentStatus === "canceled" && status === "delivered") isValidTransition = true', and Web Admin renders button 'Đánh dấu Đã giao' on canceled orders |
| TC-FR10-015 | Kiểm tra chuyển trạng thái lặp về chính trạng thái hiện tại (Self-loop: confirmed -> confirmed) | **PASS** | `HTTP 400 (DB status='confirmed')` | - |
| TC-FR10-016 | Từ chối giá trị status nằm ngoài danh mục 5 trạng thái quy định | **PASS** | `processing: HTTP 400 \| refunded: HTTP 400 (DB='pending')` | - |
| TC-FR10-017 | Từ chối giá trị status sai định dạng chữ hoa/thường hoặc thừa khoảng trắng | **PASS** | `'CONFIRMED': HTTP 400 \| ' confirmed ': HTTP 400 (DB='pending')` | - |
| TC-FR10-018 | Từ chối khi trường status là chuỗi rỗng, null, hoặc bị khuyết trong Body | **PASS** | `empty='': HTTP 400 \| null: HTTP 400 \| {}: HTTP 400 (DB='pending')` | - |
| TC-FR10-019 | Từ chối khi trường status sai kiểu dữ liệu (Number, Array, Object, Boolean) | **PASS** | `num=123: HTTP 400 \| arr=['confirmed']: HTTP 400 \| bool=true: HTTP 400` | - |
| TC-FR10-020 | Kiểm tra các điểm biên của order_id (0, -1, 'abc', 1, max_id + 1) | **PASS** | `id=0: 404 \| id=-1: 404 \| id='abc': 404 \| id=max+1000: 404 \| cancel(max+1000): 404` | - |
| TC-FR10-021 | Bảo mật Xác thực: Chặn cập nhật/hủy đơn hàng khi không có Token hoặc Token không hợp lệ | **PASS** | `NoToken[Admin=401, User=401] \| BadToken[Admin=403, User=403]` | - |
| TC-FR10-022 | Bảo mật Phân quyền: Chặn tài khoản User thường gọi API chuyển trạng thái tiến của Admin | **FAIL** | `HTTP 200 (DB status='confirmed')` | [CRITICAL SEC-03 & FR-12] PUT /api/admin/orders/:id/status does not verify req.user.role === 'admin'! Normal user token succeeded with HTTP 200 and changed order status to 'confirmed' |
| TC-FR10-023 | Bảo mật IDOR: Chặn User A hủy đơn hàng thuộc sở hữu của User B | **FAIL** | `PUT /orders/:id/cancel: HTTP 404 \| PUT /admin/orders/:id/status (as User A): HTTP 200 (DB='canceled')` | While PUT /api/orders/:id/cancel checks user_id (HTTP 404), User A can bypass ownership check via PUT /api/admin/orders/:id/status (HTTP 200) to cancel User B's order |
| TC-FR10-024 | Bảo mật Injection: Chặn SQL Injection và XSS payload trong order_id và status | **PASS** | `SQLi1: HTTP 400 \| SQLi2: HTTP 400 \| XSS: HTTP 400 (DB='pending')` | - |
| TC-FR10-025 | Kiểm tra Giao diện (GUI Web User, Web Admin, Mobile): Nhãn tiếng Việt, màu sắc trạng thái và ẩn/khóa nút Hủy | **FAIL** | `DOM/Code Check: viLabels=true, hideCancelOnShipping=false, adminCancelRed=false, adminLocksCanceled=false, mobileColors=false` | Web User (Profile.jsx dòng 200) vẫn hiển thị nút 'Hủy đơn' khi đơn hàng ở trạng thái 'shipping' (điều kiện: o.status !== 'delivered' && o.status !== 'canceled') - vi phạm FR-10 \| Web Admin (App.jsx dòng 825, 845) dùng màu xám (bg-gray-400) cho nút 'Hủy' đơn hàng thay vì màu đỏ - vi phạm FR-21 \| Web Admin (App.jsx dòng 862-869) hiển thị nút 'Đánh dấu Đã giao' cho đơn hàng đã ở trạng thái kết thúc 'canceled' - vi phạm FR-10 \| Mobile App (App.js dòng 960) chỉ hiển thị text trạng thái đơn hàng mà không phân biệt màu sắc giữa các trạng thái - vi phạm FR-11 |

---

## 3. Danh sách Lỗi Phát hiện trên SUT (Suspected Bugs & Reproduction Payloads)

| Bug ID | TC liên quan | Mức độ | Thành phần (File / Line) | Mô tả lỗi | Payload / Cách tái hiện |
| --- | --- | --- | --- | --- | --- |
| BUG-FR10-01 | TC-FR10-003 | **High** | `frontend-admin/src/App.jsx (dòng 217-220)` | Khi đơn hàng chuyển sang 'delivered', Dashboard Admin nhân đôi doanh thu (cộng o.total_amount * 2 = +600,000 ₫ thay vì +300,000 ₫) - vi phạm FR-13 | `Chuyển đơn #3 (total_amount=300000) từ 'shipping' sang 'delivered' và kiểm tra Tổng doanh thu trên Web Admin Dashboard.` |
| BUG-FR10-02 | TC-FR10-007 | **High** | `backend/server.js (dòng 328-339) & frontend-web/src/pages/Profile.jsx (dòng 200)` | User vẫn tự hủy được đơn hàng đang ở trạng thái 'shipping' (PUT /api/orders/:id/cancel trả về HTTP 200 và đổi status thành 'canceled' vì chỉ kiểm tra status === 'delivered' \|\| status === 'canceled') - vi phạm nghiêm trọng FR-10 | `PUT /api/orders/8/cancel với User Token khi đơn đang ở trạng thái 'shipping'` |
| BUG-FR10-03 | TC-FR10-014 | **Critical** | `backend/server.js (dòng 550-551) & frontend-admin/src/App.jsx (dòng 862-869)` | Trạng thái kết thúc 'canceled' không bị khóa: Backend cho phép chuyển đơn đã hủy sang 'delivered' (canceled -> delivered trả về HTTP 200) và Web Admin hiển thị nút 'Đánh dấu Đã giao' cho đơn đã hủy - vi phạm nghiêm trọng FR-10 | `PUT /api/admin/orders/15/status với body {"status":"delivered"} trên đơn hàng đang ở trạng thái 'canceled'` |
| BUG-FR10-04 | TC-FR10-022 | **Critical** | `backend/server.js (dòng 525)` | [CRITICAL SEC-03 / FR-12] Broken Access Control: API PUT /api/admin/orders/:id/status chỉ dùng middleware authenticateToken mà không kiểm tra req.user.role === 'admin', cho phép tài khoản User thường tự ý duyệt và chuyển trạng thái mọi đơn hàng! | `PUT /api/admin/orders/23/status với Header Authorization: Bearer <user_token> và body {"status":"confirmed"}` |
| BUG-FR10-05 | TC-FR10-023 | **High** | `backend/server.js (dòng 344 & 525)` | User A không hủy được đơn của User B qua /api/orders/:id/cancel (404), nhưng có thể xem chi tiết đơn của User B qua GET /api/orders/:id (không có auth) và hủy/đổi trạng thái đơn của User B qua PUT /api/admin/orders/:id/status! | `PUT /api/admin/orders/24/status {"status":"canceled"} bằng Token của User A` |
| BUG-FR10-06 | TC-FR10-025 | **Medium** | `frontend-web/src/pages/Profile.jsx (dòng 200), frontend-admin/src/App.jsx (dòng 825, 845, 862), frontend-mobile/App.js (dòng 960)` | Web User (Profile.jsx dòng 200) vẫn hiển thị nút 'Hủy đơn' khi đơn hàng ở trạng thái 'shipping' (điều kiện: o.status !== 'delivered' && o.status !== 'canceled') - vi phạm FR-10 \| Web Admin (App.jsx dòng 825, 845) dùng màu xám (bg-gray-400) cho nút 'Hủy' đơn hàng thay vì màu đỏ - vi phạm FR-21 \| Web Admin (App.jsx dòng 862-869) hiển thị nút 'Đánh dấu Đã giao' cho đơn hàng đã ở trạng thái kết thúc 'canceled' - vi phạm FR-10 \| Mobile App (App.js dòng 960) chỉ hiển thị text trạng thái đơn hàng mà không phân biệt màu sắc giữa các trạng thái - vi phạm FR-11 | `Mở trang Lịch sử đơn hàng (Web :5173 / Mobile) và Quản lý đơn hàng (Admin :5174) để kiểm tra nút Hủy ở trạng thái 'shipping', nút 'Đánh dấu Đã giao' ở trạng thái 'canceled' và màu sắc trạng thái.` |
