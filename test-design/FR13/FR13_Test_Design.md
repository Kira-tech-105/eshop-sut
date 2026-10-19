# Thiết kế Kiểm thử (Test Design) - FR-13: Dashboard

**Tài liệu tham chiếu:** [README.md](../../README.md) (Mục FR-13, kết hợp các ràng buộc liên quan tại FR-10, FR-11, FR-12, FR-18, FR-20, FR-21, FR-23, FR-24, SEC-02, SEC-03)
**Phương pháp:** Equivalence Partitioning (Domain Testing) & Boundary Value Analysis (BVA)
**Trọng tâm bổ sung:** Đánh giá tích hợp và kiểm thử liên phân hệ với **Phân hệ Mobile (`frontend-mobile`)**.

---

## Step 1: Identify Variables, Constraints, and Code Verification Points

Dựa trên đặc tả yêu cầu của tính năng **FR-13: Dashboard** và các yêu cầu giao thoa (Quản lý Đơn hàng FR-10/FR-18, Tính năng Mobile FR-20, Phân quyền Quản trị FR-12, Tiêu chuẩn Giao diện FR-21/FR-23/FR-24, Bảo mật SEC-02/SEC-03), dưới đây là bảng tổng hợp các biến đầu vào, biến trạng thái, ràng buộc đầu ra/GUI và các điểm cần đối chiếu với mã nguồn thực tế (SUT):

### 1.1. Bảng tổng hợp các chiều kiểm thử (Testable Dimensions)

| Phân loại | Tên biến / Chiều kiểm thử | Kiểu dữ liệu / Vị trí | Ràng buộc theo Đặc tả (SRS) | Điểm cần xác minh trên SUT (Implicit / Proposed Constraints) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Input Variables** | `orders_feed` (Tập dữ liệu đơn hàng cung cấp cho Dashboard) | Array of Objects (`GET /api/admin/orders`) | Dữ liệu đầu vào để tính toán Dashboard bao gồm toàn bộ đơn hàng trong hệ thống. Mỗi đơn hàng gồm các trường: `id`, `user_id`, `total_amount`, `status`, `created_at`. | `(Proposed: Hệ thống hiện không có API Dashboard chuyên biệt GET /api/admin/dashboard mà Frontend Web Admin tự fetch GET /api/admin/orders rồi tính toán bằng Javascript client-side. Cần xác minh định dạng dữ liệu trả về và tính sẵn sàng khi CSDL rỗng [])` |
| **1. Input Variables** | `order.status` (Trạng thái của từng đơn hàng) | String / Enum (`orders.status`) | Đơn hàng có 5 trạng thái theo State Machine (FR-10): `pending`, `confirmed`, `shipping`, `delivered`, `canceled`. **Chỉ tính doanh thu cho các đơn có `status = 'delivered'`**. | `(Proposed: Phân biệt chính xác chữ hoa/chữ thường như 'delivered' vs 'Delivered' / 'DELIVERED'; kiểm tra các giá trị dị thường như status = null, status = '', hoặc status không hợp lệ ngoài 5 trạng thái chuẩn)` |
| **1. Input Variables** | `order.total_amount` (Tổng tiền của từng đơn hàng) | Integer / Number (`orders.total_amount`) | Tổng tiền thanh toán của đơn hàng (FR-08). Phải là số tiền hợp lệ được tính từ giỏ hàng hoặc sau khi áp mã giảm giá trên Mobile/Web. | `(Proposed: Kiểm tra kiểu dữ liệu trong SQLite là INTEGER; kiểm tra trường hợp total_amount = 0 ₫ do coupon 100%, total_amount âm, số tiền cực lớn > 1 tỷ đồng có bị tràn số hoặc lỗi tính toán không)` |
| **1. Input Variables** | `Authorization` (JWT Token & Role Quản trị) | HTTP Request Header (`Authorization: Bearer <token>`) | Phân hệ Admin chỉ dành cho tài khoản có `role = 'admin'`. API lấy dữ liệu quản trị phải yêu cầu JWT Token hợp lệ và `role = 'admin'` (FR-12, SEC-02, SEC-03). | `(Proposed: Kiểm tra quyền truy cập dữ liệu Dashboard: Không gửi Token, gửi Token của User test role = 'user', Token hết hạn exp, hoặc Token giả mạo chữ ký -> Phải từ chối 401/403)` |
| **1. Input Variables** | `activeTab` (Tab hiển thị trên Web Admin) | Client State (`useState("dashboard")`) | Khi Admin chọn mục "Dashboard" trên thanh điều hướng bên trái (Sidebar), giao diện chuyển sang hiển thị bảng điều khiển Dashboard (FR-23). | `(Proposed: Kiểm tra tab Dashboard có được highlight màu xanh text-blue-400 theo FR-23 không; kiểm tra tab mặc định khi vừa đăng nhập vào Web Admin :5174)` |
| **2. State Variables** | `orders_count_state` (Số lượng đơn hàng tồn tại trong CSDL) | Database State (`COUNT(*) FROM orders`) | Tổng số đơn hàng trong toàn bộ hệ thống tại thời điểm truy vấn. | `(Proposed: Kiểm tra 4 trạng thái biên: 1) CSDL rỗng hoàn toàn 0 đơn hàng; 2) Có 1 đơn hàng duy nhất; 3) Có nhiều đơn hàng; 4) Có hàng nghìn đơn hàng)` |
| **2. State Variables** | `delivered_orders_distribution` (Tỷ lệ phân bổ đơn hàng đã giao) | Database State (`orders.status`) | Trạng thái phân bổ của các đơn hàng đối với điều kiện tính doanh thu (`status = 'delivered'`). | `(Proposed: Kiểm tra các trạng thái CSDL: 1) Không có đơn nào delivered (tất cả là pending/confirmed/shipping/canceled); 2) Một phần đơn hàng là delivered; 3) Tất cả các đơn hàng đều là delivered)` |
| **2. State Variables** | `order_lifecycle_update` (Cập nhật trạng thái đơn hàng thời gian thực) | State Machine Action (`PUT /api/admin/orders/:id/status`) | Khi Admin cập nhật trạng thái đơn hàng (ví dụ: từ `shipping -> delivered` hoặc thao tác chuyển đổi khác), chỉ số trên Dashboard phải phản ánh đúng dữ liệu mới nhất. | `(Proposed: Sau khi Admin bấm "Hoàn thành" đơn hàng trên tab Quản lý Đơn hàng, quay lại Dashboard thì Tổng doanh thu có tự động tăng thêm đúng bằng total_amount của đơn đó không)` |
| **3. Output & GUI Constraints** | `Tổng doanh thu (Delivered)` (Chỉ số Doanh thu) | Number / Currency String trên UI | - **Công thức nghiệp vụ đúng (SRS)**: $\text{Tổng doanh thu} = \sum (\text{total\_amount})$ của **chỉ các đơn** có `status = 'delivered'`.<br>- **Định dạng tiền tệ (FR-21)**: Luôn dùng ký hiệu `₫` với định dạng phân cách hàng nghìn (ví dụ: `150,000 ₫`, `0 ₫`).<br>- **Màu sắc hiển thị**: Số tiền màu xanh lá (`text-green-600`).<br>- **Nhãn hiển thị**: "Tổng doanh thu (Delivered)". | `(Proposed: ĐỐI CHIẾU MÃ NGUỒN SUT: Tại frontend-admin/src/App.jsx dòng 218: 'if (o.status === "delivered") return sum + o.total_amount * 2;' -> Phát hiện BUG NGHIÊM TRỌNG: Doanh thu bị nhân đôi (* 2) so với thực tế! Cần thiết kế test case bắt lỗi này)` |
| **3. Output & GUI Constraints** | `Tổng số đơn hàng` (Chỉ số Số lượng Đơn) | Integer / Number trên UI | - **Đặc tả (SRS)**: Hiển thị tổng số đơn hàng có trong hệ thống (tất cả các trạng thái).<br>- **Nhãn hiển thị**: "Tổng số đơn hàng".<br>- **Giá trị**: Số nguyên không âm $\ge 0$. | `(Proposed: Khi CSDL rỗng, hiển thị '0' đơn hàng rõ ràng, không bị trống hoặc lỗi hiển thị NaN)` |
| **3. Output & GUI Constraints** | Bố cục Thẻ Chỉ số (Dashboard Cards Layout) | HTML/CSS Component (`grid grid-cols-2 gap-4`) | Giao diện hiển thị dạng lưới 2 cột, gồm 2 thẻ thống kê: Thẻ Tổng doanh thu và Thẻ Tổng số đơn hàng. | `(Proposed: Kiểm tra độ hiển thị rõ ràng, không bị vỡ layout khi số doanh thu lên tới hàng tỷ đồng)` |
| **3. Output & GUI Constraints** | Tiêu chuẩn Ngôn ngữ & Tiêu đề Trang (FR-21) | DOM Elements (`<h1>`, `<h2>`, text labels) | - **Nhất quán ngôn ngữ (FR-21)**: Toàn bộ giao diện dùng tiếng Việt (trừ thuật ngữ kỹ thuật chuẩn).<br>- **Tiêu đề trang (FR-21)**: Mỗi trang có đúng 1 thẻ `<h1>` mô tả nội dung trang. | `(Proposed: Kiểm tra xem chữ "Dashboard" có được Việt hóa thành "Bảng điều khiển" không; kiểm tra số lượng thẻ <h1> trên trang Web Admin - hiện App.jsx dùng <h1>EShop Admin</h1> ở Sidebar và <h2>Dashboard</h2> ở nội dung chính)` |
| **4. Implicit / Unstated Constraints** | Tương tác Liên phân hệ Mobile (`frontend-mobile`) | Mobile Client Actions (Checkout, Cancel) | Các đơn hàng tạo từ Mobile App (FR-20) hoặc hủy trên Mobile App phải phản ánh chính xác lên Dashboard của Web Admin. | `(Proposed: Khi User checkout trên Mobile, số đơn Dashboard tăng 1; khi User hủy đơn trên Mobile, doanh thu Dashboard không đổi; khi Admin giao đơn Mobile thành công, doanh thu Dashboard tăng)` |
| **4. Implicit / Unstated Constraints** | Phạm vi Phân hệ Mobile (Mobile Scope & Security) | React Native Client (`frontend-mobile/App.js`) | Mobile App được thiết kế thuần túy cho khách hàng (FR-20), không được phép chứa hoặc lộ giao diện Dashboard quản trị hay gọi trái phép API Admin. | `(Proposed: Kiểm tra khi Admin đăng nhập trên Mobile App thì không có màn hình Dashboard và Mobile không gọi /api/admin/orders)` |

---

### 1.2. Phân tích Chi tiết Điểm Xác minh Mã nguồn (SUT Code Verification Points)

Qua kiểm tra trực tiếp mã nguồn của hệ thống EShop tại `frontend-admin/src/App.jsx`, `frontend-mobile/App.js` và `backend/server.js`, ghi nhận các phát hiện kỹ thuật cốt lõi cần tập trung kiểm thử:

1. **Lỗ hổng tính toán Doanh thu (Critical Business Logic Bug)**:
   - Trong `frontend-admin/src/App.jsx` (dòng 217-220):
     ```javascript
     const totalRevenue = orders.reduce((sum, o) => {
       if (o.status === "delivered") return sum + o.total_amount * 2;
       return sum;
     }, 0);
     ```
   - **Đặc tả đúng (SRS FR-13)**: Doanh thu là tổng `total_amount` của các đơn có `status = 'delivered'`.
   - **Triển khai sai thực tế (SUT)**: Code cố tình nhân đôi `o.total_amount * 2`, dẫn đến doanh thu hiển thị gấp đôi số tiền thực tế nhận được. Đây là ca kiểm thử trọng tâm cần xác minh tự động.

2. **Cơ chế tính toán hoàn toàn phía Client (Architecture Constraint)**:
   - Backend `server.js` **không** có endpoint `/api/admin/dashboard` để trả về các con số thống kê tổng hợp từ CSDL (`SUM`, `COUNT`).
   - Frontend Web Admin gọi `GET /api/admin/orders` để lấy toàn bộ bản ghi đơn hàng về bộ nhớ và dùng hàm `reduce()` để tính.
   - Do đó, tính đúng đắn của Dashboard phụ thuộc trực tiếp vào kết quả trả về của API `/api/admin/orders` và logic xử lý mảng `orders` tại client.

3. **Mối liên hệ giữa Phân hệ Mobile (`frontend-mobile`) và Dashboard FR-13**:
   - Phân hệ Mobile thực hiện các hành vi nguồn tạo dữ liệu cho Dashboard:
     - User đặt hàng trên Mobile (`handleCheckout` gọi `POST /api/checkout`) $\rightarrow$ sinh ra đơn hàng `status = 'pending'`.
     - User hủy đơn hàng trên Mobile (`cancelOrder` gọi `PUT /api/orders/:id/cancel`) $\rightarrow$ chuyển đơn sang `status = 'canceled'`.
     - User áp dụng mã giảm giá trên Mobile $\rightarrow$ quyết định giá trị `total_amount` được lưu vào CSDL.
   - Mobile App không có màn hình Dashboard (FR-20 chỉ gồm các màn hình khách hàng).

4. **Ràng buộc Lọc Trạng thái (Status Filter Constraint)**:
   - Các đơn hàng mang trạng thái `pending`, `confirmed`, `shipping`, `canceled` phải bị loại trừ hoàn toàn khỏi công thức tính Tổng doanh thu, nhưng **vẫn phải được tính** vào Tổng số đơn hàng (`orders.length`).

5. **Tuân thủ Chuẩn GUI (FR-21 & FR-23)**:
   - Định dạng tiền tệ: Phải có dấu phẩy/chấm phân cách hàng nghìn và ký hiệu `₫` (`toLocaleString() ₫`).
   - Cấu trúc thẻ tiêu đề: Kiểm tra số lượng thẻ `<h1>` trên trang và nhãn ngôn ngữ tiếng Việt theo FR-21.

---

## Step 2: Equivalence Partitioning (Domain Testing)

### 2.1. Giải thích Logic Phân vùng Tương đương (Partitioning Logic)

Dựa trên các biến và ràng buộc đã xác định ở Step 1 cùng đặc thù kiến trúc tính toán Dashboard và phân hệ Mobile, miền giá trị của tính năng **FR-13: Dashboard** được phân chia thành các phân vùng tương đương độc lập (mutually exclusive sub-domains) theo 6 chiều kiểm thử cốt lõi:

1. **Chiều `order.status` (Quy tắc lọc trạng thái tính doanh thu)**:
   - **Phân vùng Hợp lệ tính Doanh thu (EP-Valid - Revenue Inclusivity)**: Đơn hàng có `status = 'delivered'`. Bắt buộc phải được cộng vào Tổng doanh thu với tỷ lệ 1:1 (`+ o.total_amount`).
   - **Phân vùng Hợp lệ không tính Doanh thu (EP-Valid - Revenue Exclusivity)**: Các đơn hàng có trạng thái hợp lệ khác trong vòng đời: `pending`, `confirmed`, `shipping`, `canceled`. Tuyệt đối **không** được tính vào Tổng doanh thu, nhưng **bắt buộc phải được tính** vào Tổng số đơn hàng.
   - **Phân vùng Không hợp lệ / Dị thường (EP-Invalid - Abnormal Status)**: Trạng thái sai chữ hoa/thường (`'Delivered'`, `'DELIVERED'`), trạng thái ngoài danh mục (`'unknown'`, `'refunded'`), hoặc giá trị rỗng/null. Hệ thống không được cộng các đơn này vào doanh thu.

2. **Chiều `order.total_amount` (Giá trị tiền tệ & Tính đúng đắn của phép tính)**:
   - **Phân vùng Hợp lệ thông thường (EP-Valid)**: Số nguyên dương chuẩn ($> 0$, ví dụ: $300,000 \text{ ₫}$, $1,500,000 \text{ ₫}$). Doanh thu phải được cộng chính xác $1 \times \text{total\_amount}$, **không bị nhân đôi** như lỗi `o.total_amount * 2` tại [App.jsx dòng 218](frontend-admin/src/App.jsx).
   - **Phân vùng Đơn hàng 0 đồng (EP-Valid - Zero Amount)**: Đơn hàng có `total_amount = 0` (do áp dụng mã giảm giá 100% hoặc quà tặng). Khi `delivered`, Tổng doanh thu cộng 0 (không đổi), Tổng số đơn tăng 1.
   - **Phân vùng Giá trị cực lớn (EP-Valid - Large Scale)**: Đơn hàng có giá trị hàng trăm triệu hoặc hàng tỷ đồng (ví dụ: $500,000,000 \text{ ₫}$). Phép tính không bị tràn số (integer overflow), hiển thị đầy đủ phân cách hàng nghìn.
   - **Phân vùng Dữ liệu bất thường (EP-Invalid - Data Integrity)**: Giá trị âm ($< 0$) hoặc giá trị `null`/`undefined`/`NaN`. Hệ thống phải xử lý an toàn (fallback về 0), không được làm giảm trừ doanh thu hoặc gây lỗi hiển thị `NaN ₫` trên giao diện.

3. **Chiều Phân bổ Tập dữ liệu Đơn hàng trong CSDL (Dataset Distribution)**:
   - **Tập dữ liệu rỗng (EP-Valid - Empty State)**: CSDL chưa có bất kỳ đơn hàng nào (`orders = []`). Dashboard hiển thị Tổng doanh thu: `0 ₫`, Tổng số đơn hàng: `0`. Không bị crash runtime.
   - **Tập dữ liệu không có đơn Delivered (EP-Valid - Zero Delivered)**: Hệ thống có nhiều đơn hàng nhưng toàn bộ ở trạng thái `pending`, `confirmed`, `shipping`, `canceled`. Tổng số đơn hàng $> 0$, nhưng Tổng doanh thu phải là `0 ₫`.
   - **Tập dữ liệu hỗn hợp (EP-Valid - Mixed State)**: Có cả đơn đã giao và các đơn chưa giao/đã hủy. Tổng doanh thu bằng đúng tổng tiền của các đơn `delivered`; Tổng số đơn bằng độ dài mảng `orders.length`.
   - **Tập dữ liệu 100% Delivered (EP-Valid - All Delivered)**: Toàn bộ đơn hàng trong hệ thống đều đã giao thành công. Doanh thu bằng tổng toàn bộ các đơn hàng.

4. **Chiều Đồng bộ Trạng thái theo Vòng đời Đơn hàng từ Phân hệ Mobile (Mobile Lifecycle State Sync)**:
   - **Tạo đơn từ Mobile (EP-Valid)**: Khi User checkout trên Mobile App, đơn hàng được tạo với `status = 'pending'`, Tổng số đơn trên Dashboard tăng 1, Doanh thu giữ nguyên.
   - **Hủy đơn từ Mobile (EP-Valid)**: Khi User hủy đơn trên Mobile App (`pending -> canceled`), Tổng số đơn giữ nguyên, Doanh thu không bị thay đổi.
   - **Hoàn thành đơn hàng (EP-Valid)**: Khi Admin chuyển trạng thái đơn hàng Mobile từ `shipping -> delivered`, Dashboard tăng Tổng doanh thu thêm đúng bằng `total_amount` của đơn đó.
   - **Chuyển đổi sai quy tắc (EP-Invalid / Security)**: Cố tình chuyển đổi trạng thái bất hợp lệ từ `canceled -> delivered` (vi phạm State Machine FR-10). Hệ thống phải từ chối chuyển đổi; Dashboard không bị tăng doanh thu sai lệch.

5. **Chiều Phân quyền & Kiểm soát Truy cập Dữ liệu Dashboard (Access Control & Security - FR-12, SEC-02, SEC-03)**:
   - **Quyền Quản trị viên (EP-Valid)**: Admin có token JWT hợp lệ (`role = 'admin'`) truy cập Web Admin và gọi `GET /api/admin/orders` thành công (HTTP 200).
   - **Người dùng thường trên Mobile (EP-Invalid / Security)**: User thông thường (`role = 'user'`) cố gọi `GET /api/admin/orders` hoặc truy cập Web Admin `:5174`. Bị từ chối (`403 Forbidden`) để bảo vệ dữ liệu kinh doanh của shop.
   - **Khách vãng lai (EP-Invalid / Security)**: Không có Token gọi `GET /api/admin/orders`. Bị từ chối (`401 Unauthorized`).
   - **Phạm vi Phân hệ Mobile (EP-Valid / Scope)**: Tài khoản Admin đăng nhập trên Mobile App chỉ có các tính năng mua sắm cá nhân của FR-20, không hiển thị Dashboard quản trị.

6. **Chiều Tiêu chuẩn Giao diện & Hiển thị (GUI Compliance - FR-21, FR-23)**:
   - **Định dạng tiền tệ**: Chuẩn ký hiệu `₫` với dấu phân cách hàng nghìn (ví dụ: `1,500,000 ₫`, `0 ₫`).
   - **Nhãn hiển thị**: Thẻ thống kê ghi rõ "Tổng doanh thu (Delivered)" và "Tổng số đơn hàng".
   - **Điều hướng & Cấu trúc trang**: Tab "Dashboard" trên sidebar được highlight (`text-blue-400`); kiểm tra tiêu chuẩn mỗi trang có đúng 1 thẻ `<h1>` theo FR-21.

---

### 2.2. Bảng Phân vùng Tương đương (Equivalence Partitioning Table)

| Partition ID | Variable / Dimension | Partition Type | Condition / Sub-domain Description | Representative Sample Value | Expected System Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **EP-FR13-01** | `order.status` x `total_amount` | Valid | Đơn hàng có `status = 'delivered'` và `total_amount > 0` | Đơn hàng có `status: 'delivered', total_amount: 300000` | Được tính vào Tổng doanh thu với tỷ lệ 1:1 (`+ 300,000 ₫`), **không bị nhân đôi** (`* 2`); Tổng số đơn tăng 1. |
| **EP-FR13-02** | `order.status` | Valid | Đơn hàng có `status = 'pending'` (Chờ xác nhận, vd: vừa checkout từ Mobile) | Đơn hàng có `status: 'pending', total_amount: 500000` | **Không** được cộng vào Tổng doanh thu (+ 0 ₫); Tổng số đơn hàng tăng 1. |
| **EP-FR13-03** | `order.status` | Valid | Đơn hàng có `status = 'confirmed'` (Đã xác nhận) | Đơn hàng có `status: 'confirmed', total_amount: 400000` | **Không** được cộng vào Tổng doanh thu (+ 0 ₫); Tổng số đơn hàng tăng 1. |
| **EP-FR13-04** | `order.status` | Valid | Đơn hàng có `status = 'shipping'` (Đang giao hàng) | Đơn hàng có `status: 'shipping', total_amount: 250000` | **Không** được cộng vào Tổng doanh thu (+ 0 ₫); Tổng số đơn hàng tăng 1. |
| **EP-FR13-05** | `order.status` | Valid | Đơn hàng có `status = 'canceled'` (Đã hủy, vd: bấm Hủy trên Mobile) | Đơn hàng có `status: 'canceled', total_amount: 600000` | **Không** được cộng vào Tổng doanh thu (+ 0 ₫); Tổng số đơn hàng tăng 1. |
| **EP-FR13-06** | `order.status` | Invalid | Đơn hàng có `status` sai case (chữ hoa) hoặc ngoài danh mục 5 trạng thái | `status: 'Delivered'` hoặc `'DELIVERED'` hoặc `'refunded'` | Hệ thống chỉ so sánh chính xác `'delivered'`; không cộng các đơn sai lệch này vào doanh thu. |
| **EP-FR13-07** | `order.total_amount` | Valid | Đơn hàng có `status = 'delivered'` nhưng `total_amount = 0 ₫` (Giảm giá 100% qua coupon) | Đơn hàng có `status: 'delivered', total_amount: 0` | Tổng doanh thu cộng thêm 0 ₫ (giữ nguyên); Tổng số đơn hàng tăng 1. |
| **EP-FR13-08** | `order.total_amount` | Valid | Đơn hàng có `status = 'delivered'` với giá trị tiền lớn | Đơn hàng có `status: 'delivered', total_amount: 500000000` | Tính toán chính xác số học, hiển thị định dạng `500,000,000 ₫` mà không bị tràn số hay lỗi hiển thị. |
| **EP-FR13-09** | `order.total_amount` | Invalid | Đơn hàng có `total_amount` mang giá trị âm ($< 0$) do dữ liệu lỗi | Đơn hàng có `status: 'delivered', total_amount: -100000` | Hệ thống xử lý an toàn (bỏ qua hoặc fallback về 0), không làm giảm trừ doanh thu phi lý. |
| **EP-FR13-10** | `order.total_amount` | Invalid | Đơn hàng có `total_amount` là `null`, `undefined`, hoặc chuỗi không phải số | Đơn hàng có `status: 'delivered', total_amount: null` | Xử lý an toàn (fallback về 0), không gây lỗi hiển thị `NaN ₫` trên giao diện. |
| **EP-FR13-11** | `orders_count_state` | Valid | CSDL rỗng hoàn toàn (0 đơn hàng trong hệ thống) | Mảng `orders = []` (CSDL có 0 đơn hàng) | Dashboard hiển thị Tổng doanh thu là `0 ₫`, Tổng số đơn hàng là `0`; không bị lỗi runtime. |
| **EP-FR13-12** | `delivered_orders_distribution` | Valid | CSDL có nhiều đơn hàng nhưng không có bất kỳ đơn nào `delivered` | CSDL có 4 đơn: 1 pending, 1 confirmed, 1 shipping, 1 canceled | Tổng doanh thu hiển thị chính xác `0 ₫`; Tổng số đơn hàng hiển thị đúng `4`. |
| **EP-FR13-13** | `delivered_orders_distribution` | Valid | CSDL có tập đơn hàng hỗn hợp (nhiều trạng thái khác nhau) | 2 đơn delivered (300k, 200k), 1 pending (500k), 1 canceled (100k) | Tổng doanh thu hiển thị đúng `500,000 ₫` (không bị nhân đôi thành 1,000,000 ₫); Tổng số đơn hiển thị `4`. |
| **EP-FR13-14** | `order_lifecycle_update` | Valid | Admin chuyển trạng thái đơn hàng từ `shipping -> delivered` | Gọi `PUT /api/admin/orders/:id/status` với body `{ "status": "delivered" }` cho đơn 300,000 ₫ | Chuyển trạng thái thành công; Dashboard refetch dữ liệu và Tổng doanh thu tăng thêm đúng `300,000 ₫`. |
| **EP-FR13-15** | `Authorization` & `role` | Security | User thông thường trên Mobile (`role = 'user'`) gọi API lấy dữ liệu Dashboard `/api/admin/orders` | Request `GET /api/admin/orders` với Header `Authorization: Bearer <user_token>` | HTTP 403 Forbidden; từ chối truy cập dữ liệu quản trị để bảo vệ bí mật kinh doanh (FR-12, SEC-03). |
| **EP-FR13-16** | `Authorization` & `role` | Security | Khách vãng lai (Guest không gửi Token) gọi API `/api/admin/orders` | Request `GET /api/admin/orders` không có header `Authorization` | HTTP 401 Unauthorized; từ chối truy cập vì chưa xác thực (FR-12, SEC-02). |
| **EP-FR13-17** | `GUI Formatting` & `FR-21` | Valid / GUI | Kiểm tra chuẩn giao diện: Đơn vị tiền tệ `₫`, phân cách hàng nghìn, và thẻ `<h1>` duy nhất | Kiểm tra DOM trên trang Dashboard | - Hiển thị số tiền kèm ký hiệu `₫` và phân cách hàng nghìn (ví dụ: `150,000 ₫`).<br>- Tab "Dashboard" được highlight trên Sidebar.<br>- Mỗi trang có đúng 1 thẻ `<h1>` theo FR-21. |

---

## Step 3: Boundary Value Analysis (BVA)

### 3.1. Giải thích Logic Phân tích Giá trị Biên (Boundary Analysis Logic)

Tính năng **FR-13: Dashboard** bao gồm cả các chiều biến liên tục (giá trị tiền tệ `total_amount`), biến rời rạc/tập hợp (số lượng đơn hàng, số đơn đã giao), và các ranh giới trạng thái/phân quyền (State Lifecycle & Authorization Boundaries). Phân tích giá trị biên (BVA) tập trung vào 6 nhóm ranh giới cụ thể:

1. **Ranh giới Kích thước Tập hợp Đơn hàng trong CSDL (Collection Size Boundaries)**:
   - `min = 0` (CSDL rỗng hoàn toàn): Dashboard hiển thị Tổng doanh thu là `0 ₫`, Tổng số đơn hàng là `0`.
   - `min + 1 = 1` (Đúng 1 đơn hàng duy nhất): Kiểm tra khi đơn đó là `delivered` (Doanh thu = `total_amount`) vs khi đơn đó là `pending` (Doanh thu = `0 ₫`).
   - `Multiple = 2` (Ranh giới tập hợp nhiều hơn 1): 1 đơn `delivered` và 1 đơn `pending`.

2. **Ranh giới Tỷ lệ Phân bổ Đơn hàng `delivered` (Delivered Distribution Boundaries)**:
   - Xét tập hợp $N$ đơn hàng ($N > 0$):
     - `min = 0` đơn delivered: Toàn bộ $N$ đơn đều chưa giao (`pending`/`confirmed`/`shipping`/`canceled`) $\rightarrow$ Doanh thu = `0 ₫`.
     - `min + 1 = 1` đơn delivered: Đúng 1 đơn duy nhất delivered trong $N$ đơn $\rightarrow$ Doanh thu = `total_amount` của đơn đó.
     - `max - 1 = N - 1` đơn delivered: $N - 1$ đơn delivered, 1 đơn bị hủy $\rightarrow$ Doanh thu = tổng $N - 1$ đơn.
     - `max = N` đơn delivered ($100\%$ đơn delivered): Toàn bộ đơn hàng đều delivered $\rightarrow$ Doanh thu = tổng toàn bộ $N$ đơn.

3. **Ranh giới Giá trị Tiền tệ của Đơn hàng (`order.total_amount` Numerical Range Boundaries)**:
   - Điểm biên số tiền tối thiểu hợp lệ là `0 ₫` (áp mã giảm giá 100%):
     - `min - 1 = -1 ₫`: Số tiền âm bất thường (dữ liệu lỗi trong CSDL) $\rightarrow$ Hệ thống không được trừ lùi doanh thu.
     - `min = 0 ₫`: Đơn hàng 0 đồng $\rightarrow$ Khi `delivered`, Doanh thu cộng 0 (không đổi), Tổng số đơn tăng 1.
     - `min + 1 = 1 ₫`: Đơn hàng giá trị dương nhỏ nhất $\rightarrow$ Doanh thu tăng đúng 1 ₫, hiển thị `1 ₫`.
     - `max = 2,147,483,647 ₫` (Ngưỡng INT_MAX 32-bit có dấu trong SQLite/C) và hàng tỷ đồng $\rightarrow$ Tính toán chính xác số học, hiển thị đầy đủ phân cách hàng nghìn `2,147,483,647 ₫` mà không bị tràn số (integer overflow).

4. **Ranh giới Vòng đời Trạng thái Đơn hàng (State Lifecycle Boundaries - FR-10 & FR-13)**:
   - Ngay trước trạng thái kết thúc: Đơn hàng ở trạng thái `shipping` $\rightarrow$ Chưa được tính doanh thu (+0 ₫).
   - Ngay tại thời điểm chuyển sang trạng thái kết thúc `delivered`: Admin gọi API hoàn tất giao hàng $\rightarrow$ Doanh thu ngay lập tức tăng thêm đúng bằng `total_amount` của đơn.
   - Giữa 2 trạng thái kết thúc (`delivered` vs `canceled`): Cố tình chuyển đổi phi pháp từ `canceled -> delivered` $\rightarrow$ Bị chặn bởi State Machine FR-10; Doanh thu không được tăng sai lệch.

5. **Ranh giới Phân quyền Truy cập (Authorization & Role Boundaries - FR-12, SEC-03)**:
   - Khách vãng lai (Guest không Token) $\rightarrow$ `401 Unauthorized`.
   - Người dùng thường trên Mobile (`role = 'user'`) $\rightarrow$ `403 Forbidden` (liền kề quyền quản trị).
   - Quản trị viên (`role = 'admin'`) $\rightarrow$ `200 OK`.
   - Biến thể chuỗi `role`: `"Admin"` (viết hoa chữ cái đầu) $\rightarrow$ `403 Forbidden`.

6. **Ranh giới Hệ số Tính toán Doanh thu (Calculation Multiplier Boundary - SUT Bug Detection)**:
   - So sánh giữa hệ số chuẩn theo đặc tả ($1 \times \text{total\_amount}$) và hệ số lỗi trong code SUT ($2 \times \text{total\_amount}$ tại [App.jsx dòng 218](frontend-admin/src/App.jsx)).
   - Với đơn hàng `delivered` trị giá $500,000 \text{ ₫}$: Doanh thu đúng phải là $500,000 \text{ ₫}$. Nếu kết quả trả về là $1,000,000 \text{ ₫}$ thì vi phạm ranh giới hệ số tính toán.

---

### 3.2. Bảng Phân tích Giá trị Biên (Boundary Value Analysis Table)

| BVA ID | Target Boundary | Boundary Point Type | Test Value / Action | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **BVA-FR13-01** | Ranh giới Tập hợp Đơn hàng trong CSDL | `min` (0 đơn hàng - Empty Collection) | CSDL có 0 đơn hàng (`orders = []`) | Tổng doanh thu: `0 ₫`, Tổng số đơn hàng: `0`; không bị crash runtime. |
| **BVA-FR13-02** | Ranh giới Tập hợp Đơn hàng trong CSDL | `min + 1` (Đúng 1 đơn hàng duy nhất) | CSDL có 1 đơn hàng duy nhất có `status: 'delivered', total_amount: 150000` | Tổng doanh thu: `150,000 ₫`, Tổng số đơn hàng: `1`. |
| **BVA-FR13-03** | Ranh giới Tập hợp Đơn hàng trong CSDL | `Multiple` (2 đơn hàng: 1 delivered, 1 pending) | CSDL có 2 đơn hàng: 1 delivered (200,000 ₫), 1 pending (300,000 ₫) | Tổng doanh thu: `200,000 ₫`, Tổng số đơn hàng: `2`. |
| **BVA-FR13-04** | Ranh giới Tỷ lệ đơn `delivered` | `min` (0 đơn delivered trên tổng N đơn) | CSDL có 3 đơn: 1 pending, 1 confirmed, 1 shipping (không có đơn delivered nào) | Tổng doanh thu: `0 ₫`, Tổng số đơn hàng: `3`. |
| **BVA-FR13-05** | Ranh giới Tỷ lệ đơn `delivered` | `min + 1` (Đúng 1 đơn delivered trên tổng N đơn) | CSDL có 3 đơn: 1 delivered (100,000 ₫), 1 pending (200k), 1 canceled (300k) | Tổng doanh thu: `100,000 ₫`, Tổng số đơn hàng: `3`. |
| **BVA-FR13-06** | Ranh giới Tỷ lệ đơn `delivered` | `max - 1` (N - 1 đơn delivered, 1 đơn khác) | CSDL có 4 đơn: 3 đơn delivered (100k mỗi đơn), 1 đơn canceled (200k) | Tổng doanh thu: `300,000 ₫`, Tổng số đơn hàng: `4`. |
| **BVA-FR13-07** | Ranh giới Tỷ lệ đơn `delivered` | `max` (100% đơn đều delivered: N/N) | CSDL có 3 đơn đều `status: 'delivered'` (100k, 200k, 300k) | Tổng doanh thu: `600,000 ₫`, Tổng số đơn hàng: `3`. |
| **BVA-FR13-08** | Ranh giới Giá trị tiền tệ `total_amount` | `min - 1` (Số tiền âm: -1 ₫) | Đơn hàng có `status: 'delivered', total_amount: -1` | Hệ thống xử lý an toàn; không làm trừ lùi tổng doanh thu. |
| **BVA-FR13-09** | Ranh giới Giá trị tiền tệ `total_amount` | `min` (Số tiền bằng 0 ₫) | Đơn hàng có `status: 'delivered', total_amount: 0` | Tổng doanh thu cộng thêm 0 ₫ (giữ nguyên); Tổng số đơn hàng tăng 1. |
| **BVA-FR13-10** | Ranh giới Giá trị tiền tệ `total_amount` | `min + 1` (Số tiền dương nhỏ nhất: 1 ₫) | Đơn hàng có `status: 'delivered', total_amount: 1` | Tổng doanh thu tăng đúng 1 ₫, hiển thị `1 ₫`. |
| **BVA-FR13-11** | Ranh giới Giá trị tiền tệ `total_amount` | `max` (Số tiền rất lớn / Ngưỡng INT_MAX 32-bit: 2,147,483,647 ₫) | Đơn hàng có `status: 'delivered', total_amount: 2147483647` | Tính toán chính xác số học, hiển thị `2,147,483,647 ₫` mà không bị tràn số hay vỡ giao diện. |
| **BVA-FR13-12** | Ranh giới Vòng đời Trạng thái | `State Edge` (Ngay trước kết thúc: `shipping` vs `delivered`) | Đơn hàng 500k đang ở `shipping`, Admin chuyển sang `delivered` | - Khi đang `shipping`: Doanh thu không đổi (+0 ₫).<br>- Ngay khi chuyển sang `delivered`: Doanh thu tăng đúng `500,000 ₫`. |
| **BVA-FR13-13** | Ranh giới Vòng đời Trạng thái | `Final State Edge` (`delivered` vs `canceled`) | Đơn hàng 500k đang ở `canceled`, cố tình gửi API chuyển sang `delivered` | Bị từ chối chuyển đổi (FR-10); Doanh thu không đổi (+0 ₫). |
| **BVA-FR13-14** | Ranh giới Phân quyền Truy cập | `Auth Edge` (`role = 'user'` vs `role = 'admin'`) | Gọi `GET /api/admin/orders` lần lượt bằng token `role: 'user'` và token `role: 'admin'` | - User: `403 Forbidden`.<br>- Admin: `200 OK`. |
| **BVA-FR13-15** | Ranh giới Hệ số Tính toán Doanh thu | `Multiplier Edge` (Hệ số chuẩn 1x vs Bug nhân đôi 2x) | CSDL có 1 đơn hàng duy nhất `delivered` trị giá 500,000 ₫ | Tổng doanh thu phải là `500,000 ₫` (hệ số 1x). Nếu hiển thị `1,000,000 ₫` (hệ số 2x) thì bắt lỗi bug code SUT! |

---

## Step 4: Test Case Specification

### 4.1. Chiến lược Tổ hợp & Bao phủ (Coverage Strategy)

Bộ Test Case dưới đây kết hợp toàn bộ 17 phân vùng tương đương (`EP-FR13-01` đến `EP-FR13-17`) và 15 điểm biên (`BVA-FR13-01` đến `BVA-FR13-15`), **đặc biệt chú trọng và thiết kế trực tiếp trên Phân hệ Mobile (`frontend-mobile`)**:

1. **Luồng Vận hành & Sinh Dữ liệu Đơn hàng từ Mobile (Mobile E2E Order Life Cycle)**:
   - Toàn bộ các thao tác khởi tạo dữ liệu kiểm thử (Tạo đơn hàng mới qua Checkout, Áp dụng mã giảm giá, Hủy đơn hàng ở trạng thái `pending`/`confirmed`) được thực thi trực tiếp từ **Phân hệ Mobile** (thông qua luồng nghiệp vụ chuẩn của Mobile App hoặc gọi API endpoint mà Mobile App sử dụng: `POST /api/checkout`, `PUT /api/orders/:id/cancel`).
   - Đánh giá sự phản chiếu tức thời của các thao tác trên Mobile lên hai chỉ số cốt lõi của Dashboard: **Tổng số đơn hàng** và **Tổng doanh thu (Delivered)**.

2. **Kiểm thử Thuật toán Tính toán & Bộ lọc Trạng thái (Dashboard Logic & Multiplier Boundary)**:
   - Kiểm tra độc lập từng trạng thái: `pending`, `confirmed`, `shipping`, `delivered`, `canceled` đối với đơn hàng tạo từ Mobile.
   - Bắt trực diện lỗi logic nghiêm trọng trong mã nguồn SUT ([App.jsx dòng 218](frontend-admin/src/App.jsx)) nơi doanh thu bị nhân đôi ($2 \times \text{total\_amount}$) thay vì tính $1 \times \text{total\_amount}$.

3. **Kiểm thử Phân quyền, Giới hạn Phạm vi & An toàn Dữ liệu Mobile (Mobile Security & Scope Boundaries)**:
   - Xác minh người dùng thông thường trên Mobile App (`role = 'user'`) bị từ chối khi cố tình truy cập tài nguyên số liệu kinh doanh của Admin (`GET /api/admin/orders`).
   - Xác minh tài khoản Admin (`admin@eshop.com`) khi đăng nhập trên Mobile App tuân thủ đúng phạm vi khách hàng (FR-20), không làm lộ màn hình Dashboard quản trị hay các API nhạy cảm.

---

### 4.2. Bảng Đặc tả Test Case (Test Case Specification Table)

| TC ID | Title / Objective | Technique | Traceability | Preconditions | Test Steps & Input Data | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-FR13-001** | [Dashboard Baseline] Kiểm tra Dashboard khi hệ thống chưa có đơn hàng nào (CSDL rỗng 0 đơn) | EP + BVA | `EP-FR13-11`, `BVA-FR13-01` | CSDL chưa có đơn hàng nào (`orders` rỗng). Đã đăng nhập tài khoản Admin (`admin@eshop.com`). | 1. Đăng nhập Admin vào Web Admin `:5174`.<br>2. Mở tab "Dashboard".<br>3. Kiểm tra giá trị hiển thị tại thẻ Tổng doanh thu và Tổng số đơn hàng. | 1. Thẻ "Tổng doanh thu (Delivered)" hiển thị `0 ₫`.<br>2. Thẻ "Tổng số đơn hàng" hiển thị `0`.<br>3. Không có lỗi runtime hoặc crash giao diện. | Orders: 0, SUT Revenue: 0 ₫, SRS Expected: 0 ₫ | **PASS** |
| **TC-FR13-002** | [Mobile Flow] Người dùng tạo đơn hàng từ Mobile App $\rightarrow$ Dashboard ghi nhận Tổng số đơn tăng 1, Doanh thu không đổi (+0 ₫) | EP + BVA | `EP-FR13-02`, `BVA-FR13-02`, `BVA-FR13-03` | User test (`test@eshop.com`) đã đăng nhập trên Mobile App. CSDL ban đầu có $N$ đơn, doanh thu $R$. | 1. Trên Mobile App, thêm sản phẩm (300,000 ₫) vào giỏ.<br>2. Tiến hành Checkout trên Mobile (`POST /api/checkout`).<br>3. Đơn hàng mới được tạo ở trạng thái `pending`.<br>4. Mở Dashboard Web Admin quan sát. | 1. Tổng số đơn hàng trên Dashboard tăng thêm đúng 1 đơn ($N + 1$).<br>2. Tổng doanh thu giữ nguyên $R$ (+ 0 ₫) vì đơn đang ở `pending`. | Orders: 1, SUT Revenue: 0 ₫, Expected Revenue: 0 ₫ | **PASS** |
| **TC-FR13-003** | [Mobile Flow] Người dùng hủy đơn hàng trực tiếp trên Mobile App $\rightarrow$ Dashboard giữ nguyên Tổng số đơn, Doanh thu không đổi (+0 ₫) | EP + BVA | `EP-FR13-05`, `BVA-FR13-13` | Đơn hàng của User trên Mobile đang ở trạng thái `pending` (trị giá 500,000 ₫). | 1. Mở màn hình Hồ sơ (Profile) trên Mobile App.<br>2. Tại danh sách đơn hàng, bấm nút "Hủy đơn" (`PUT /api/orders/:id/cancel`).<br>3. Đơn hàng chuyển sang `status = 'canceled'`.<br>4. Kiểm tra Dashboard Web Admin. | 1. Tổng số đơn hàng không đổi.<br>2. Tổng doanh thu không đổi (+0 ₫) do đơn đã hủy không được tính doanh thu. | Canceled Order Status: canceled, Total Orders: 2, Revenue: 0 ₫ | **PASS** |
| **TC-FR13-004** | [Mobile Flow] Đơn hàng Mobile được Admin duyệt xác nhận (`pending -> confirmed`) $\rightarrow$ Doanh thu Dashboard vẫn không cộng (+0 ₫) | EP | `EP-FR13-03`, `BVA-FR13-04` | Có đơn hàng tạo từ Mobile đang ở trạng thái `pending` (trị giá 400,000 ₫). | 1. Admin gọi `PUT /api/admin/orders/:id/status` với body `{"status": "confirmed"}`.<br>2. Đơn hàng chuyển sang `confirmed`.<br>3. Kiểm tra Dashboard Web Admin. | 1. Tổng số đơn hàng không đổi.<br>2. Tổng doanh thu không đổi (+0 ₫) vì đơn `confirmed` chưa giao thành công. | Confirmed Order Status: confirmed, SUT Revenue: 0 ₫ | **PASS** |
| **TC-FR13-005** | [Mobile Flow] Đơn hàng Mobile chuyển sang đang giao (`confirmed -> shipping`) $\rightarrow$ Doanh thu Dashboard vẫn không cộng (+0 ₫) | EP + BVA | `EP-FR13-04`, `BVA-FR13-04`, `BVA-FR13-12` | Có đơn hàng tạo từ Mobile đang ở trạng thái `confirmed` (trị giá 250,000 ₫). | 1. Admin gọi `PUT /api/admin/orders/:id/status` với body `{"status": "shipping"}`.<br>2. Đơn hàng chuyển sang `shipping`.<br>3. Kiểm tra Dashboard Web Admin. | 1. Tổng số đơn hàng không đổi.<br>2. Tổng doanh thu không đổi (+0 ₫) vì đơn `shipping` chưa giao thành công. | Shipping Order Status: shipping, SUT Revenue: 0 ₫ | **PASS** |
| **TC-FR13-006** | [Mobile Flow - SUT Bug Detection] Đơn hàng Mobile được giao thành công (`shipping -> delivered`) $\rightarrow$ Doanh thu Dashboard cộng đúng 1x `total_amount` (Bắt bug nhân đôi * 2) | EP + BVA | `EP-FR13-01`, `EP-FR13-14`, `BVA-FR13-02`, `BVA-FR13-12`, `BVA-FR13-15` | Đơn hàng tạo từ Mobile trị giá 300,000 ₫ đang ở `shipping`. Doanh thu Dashboard ban đầu là 0 ₫. | 1. Admin chuyển đơn hàng sang `delivered` (`PUT /api/admin/orders/:id/status`).<br>2. Tải lại trang Dashboard Web Admin.<br>3. Đối chiếu Tổng doanh thu hiển thị. | 1. Tổng doanh thu phải hiển thị chính xác `300,000 ₫` (tỷ lệ chuẩn 1x).<br>2. **Bắt lỗi SUT**: Nếu hiển thị `600,000 ₫` do code `o.total_amount * 2` thì đánh dấu FAIL. | SRS Expected: 300,000 ₫, SUT Actual: 600,000 ₫ (Multiplier Bug * 2 tại `App.jsx:218`) | **FAIL** |
| **TC-FR13-007** | [Mobile Flow] Đặt hàng từ Mobile có áp dụng Mã giảm giá (Coupon FR-09) $\rightarrow$ Doanh thu Dashboard ghi nhận đúng số tiền sau giảm giá | EP | `EP-FR13-01`, `EP-FR13-13` | Có mã giảm giá `BIGBUY` (giảm 50,000 ₫ cho đơn từ 500k). | 1. User đặt sản phẩm 500,000 ₫ trên Mobile App.<br>2. Nhập mã `BIGBUY` $\rightarrow$ `total_amount` thực trả là `450,000 ₫`.<br>3. Hoàn tất đặt hàng.<br>4. Admin chuyển trạng thái đơn sang `delivered`.<br>5. Kiểm tra Dashboard. | 1. Doanh thu Dashboard tăng thêm đúng `450,000 ₫` (số tiền sau chiết khấu, không phải 500k).<br>2. Tổng số đơn hàng tăng 1. | SRS Expected: 450,000 ₫, SUT Actual: 900,000 ₫ | **FAIL** |
| **TC-FR13-008** | [Mobile Flow] Đặt hàng từ Mobile với đơn hàng 0 đồng (Coupon giảm 100%) $\rightarrow$ Khi delivered, Doanh thu tăng 0 ₫, Tổng số đơn tăng 1 | EP + BVA | `EP-FR13-07`, `BVA-FR13-09` | Hệ thống có mã giảm giá 100% hoặc sản phẩm 0 ₫. | 1. User đặt đơn hàng trị giá 0 ₫ trên Mobile App.<br>2. Chuyển đơn hàng sang `status = 'delivered'`.<br>3. Kiểm tra số liệu Dashboard. | 1. Tổng số đơn hàng tăng thêm 1.<br>2. Tổng doanh thu cộng thêm `0 ₫` (giữ nguyên số dư hiện tại), không gây lỗi chia 0 hay tính toán. | Orders: 1, SUT Revenue: 0 ₫ | **PASS** |
| **TC-FR13-009** | [Mobile Flow] Đơn hàng Mobile có giá trị dương nhỏ nhất (1 ₫) khi delivered $\rightarrow$ Doanh thu tăng đúng 1 ₫ | BVA | `BVA-FR13-10` | CSDL có đơn hàng tạo từ Mobile trị giá `total_amount = 1`. | 1. Chuyển đơn hàng 1 ₫ sang `status = 'delivered'`.<br>2. Kiểm tra Dashboard Web Admin. | 1. Tổng doanh thu tăng đúng `1 ₫`, hiển thị chuẩn định dạng `... ₫`.<br>2. Tổng số đơn tăng 1. | SRS Expected: 1 ₫, SUT Actual: 2 ₫ | **FAIL** |
| **TC-FR13-010** | [Mobile Flow] Đơn hàng Mobile có giá trị rất lớn (500,000,000 ₫) $\rightarrow$ Doanh thu tính toán chuẩn xác, không tràn số | EP + BVA | `EP-FR13-08`, `BVA-FR13-11` | User đặt nhiều thiết bị cao cấp trên Mobile tổng trị giá 500,000,000 ₫. | 1. Đơn hàng chuyển sang `status = 'delivered'`.<br>2. Kiểm tra hiển thị Dashboard. | 1. Doanh thu hiển thị chuẩn định dạng phân cách hàng nghìn `500,000,000 ₫`.<br>2. Không bị tràn số (integer overflow) hoặc vỡ giao diện. | SRS Expected: 500,000,000 ₫, SUT Actual: 1,000,000,000 ₫ | **FAIL** |
| **TC-FR13-011** | [Boundary] CSDL có nhiều đơn hàng từ Mobile nhưng không có bất kỳ đơn nào `delivered` | EP + BVA | `EP-FR13-12`, `BVA-FR13-04` | CSDL gồm 4 đơn từ Mobile: 1 pending, 1 confirmed, 1 shipping, 1 canceled. | 1. Mở trang Dashboard Web Admin.<br>2. Đọc thẻ Doanh thu và Số lượng đơn. | 1. Tổng doanh thu hiển thị chính xác `0 ₫`.<br>2. Tổng số đơn hàng hiển thị đúng `4`. | Orders: 4, SUT Revenue: 0 ₫ | **PASS** |
| **TC-FR13-012** | [Boundary] CSDL có tập đơn hàng hỗn hợp nhiều trạng thái | EP + BVA | `EP-FR13-13`, `BVA-FR13-05`, `BVA-FR13-06` | CSDL có 4 đơn: 2 đơn delivered (300k, 200k), 1 pending (500k), 1 canceled (100k). | 1. Mở Dashboard Web Admin.<br>2. Kiểm tra tổng hợp số liệu. | 1. Tổng doanh thu = $300k + 200k =$ `500,000 ₫` (bắt lỗi nếu hiển thị 1,000,000 ₫).<br>2. Tổng số đơn hàng = `4`. | Total Orders: 4, SRS Expected Rev: 500,000 ₫, SUT Actual Rev: 1,000,000 ₫ | **FAIL** |
| **TC-FR13-013** | [Boundary] 100% đơn hàng trong hệ thống đều là `delivered` ($N/N$) | BVA | `BVA-FR13-07` | CSDL có 3 đơn đều `status = 'delivered'` (100k, 200k, 300k). | 1. Mở Dashboard Web Admin.<br>2. Kiểm tra tổng hợp số liệu. | 1. Tổng doanh thu = `600,000 ₫`.<br>2. Tổng số đơn hàng = `3`. | Orders: 3, SRS Expected Rev: 600,000 ₫, SUT Rev: 1,200,000 ₫ | **FAIL** |
| **TC-FR13-014** | [State Machine Edge] Chặn cập nhật doanh thu khi cố tình chuyển trái phép đơn Mobile từ `canceled -> delivered` | BVA | `BVA-FR13-13` | Đơn hàng 500,000 ₫ đã bị hủy trên Mobile (`status = 'canceled'`). | 1. Gửi request `PUT /api/admin/orders/:id/status` với body `{"status": "delivered"}`.<br>2. Kiểm tra phản hồi API và Dashboard. | 1. API từ chối với HTTP 400 Bad Request (vi phạm FR-10).<br>2. Đơn vẫn giữ nguyên `canceled`.<br>3. Doanh thu Dashboard không tăng thêm (+0 ₫). | HTTP Status: 200, Response: {"message":"Order status updated"}, SUT Revenue: 1,000,000 ₫ | **FAIL** |
| **TC-FR13-015** | [Data Robustness] Xử lý an toàn khi đơn hàng mang `total_amount` âm (-1 ₫) do lỗi dữ liệu | EP + BVA | `EP-FR13-09`, `BVA-FR13-08` | CSDL có đơn hàng `delivered` bị lỗi số tiền âm (`total_amount = -100000`). | 1. Kiểm tra Dashboard Web Admin. | 1. Hệ thống xử lý an toàn; không làm trừ lùi tổng doanh thu của shop. | Revenue with negative order: 400000 ₫ (SUT: 800000 ₫) | **FAIL** |
| **TC-FR13-016** | [Data Robustness] Xử lý an toàn khi đơn hàng có `total_amount` là null/undefined/NaN | EP | `EP-FR13-10` | CSDL có đơn hàng `delivered` thiếu trường số tiền (`total_amount = null`). | 1. Kiểm tra Dashboard Web Admin. | 1. Hệ thống xử lý an toàn fallback về 0; không hiển thị `NaN ₫` trên giao diện. | Calculation with NULL: 0 (isNaN: false) | **PASS** |
| **TC-FR13-017** | [Data Robustness] Đơn hàng có `status` sai case ('Delivered', 'DELIVERED') hoặc ngoài danh mục ('refunded') | EP | `EP-FR13-06` | CSDL có đơn hàng mang `status = 'Delivered'` hoặc `'unknown'`. | 1. Kiểm tra Dashboard Web Admin. | 1. Không cộng vào Tổng doanh thu vì không khớp chính xác chuỗi chuẩn `'delivered'`. | SUT Revenue for abnormal status: 0 ₫ (Expected: 0 ₫) | **PASS** |
| **TC-FR13-018** | [Mobile Security] Người dùng thường trên Mobile (`role = 'user'`) bị từ chối khi gọi API dữ liệu Dashboard `/api/admin/orders` | EP + BVA (Security) | `EP-FR13-15`, `BVA-FR13-14` | User test (`test@eshop.com`) đã đăng nhập trên Mobile, có User JWT Token. | 1. Gửi request `GET /api/admin/orders` kèm header `Authorization: Bearer <user_token>`. | HTTP 403 Forbidden; từ chối truy cập danh sách đơn hàng toàn hệ thống để bảo vệ dữ liệu kinh doanh (FR-12, SEC-03). | HTTP Status: 200 OK, Body: 2 records exposed (lộ dữ liệu toàn shop cho User thường) | **FAIL** |
| **TC-FR13-019** | [Mobile Security] Khách vãng lai (Guest không Token) bị từ chối khi gọi API `/api/admin/orders` | EP (Security) | `EP-FR13-16` | Chưa đăng nhập (không có token). | 1. Gửi request `GET /api/admin/orders` không truyền header `Authorization`. | HTTP 401 Unauthorized; từ chối truy cập vì chưa xác thực (FR-12, SEC-02). | HTTP Status: 401 Unauthorized (`{"error":"Unauthorized"}`) | **PASS** |
| **TC-FR13-020** | [Mobile Scope] Tài khoản Admin đăng nhập trên Mobile App tuân thủ đúng phạm vi FR-20, không lộ Dashboard quản trị | EP (Scope) | `EP-FR13-15`, `BVA-FR13-14` | Có tài khoản Admin (`admin@eshop.com` / `Admin123!`). | 1. Trên Mobile App, nhập tài khoản Admin và đăng nhập.<br>2. Kiểm tra các màn hình và menu điều hướng trên Mobile App. | 1. Đăng nhập thành công vào giao diện mua sắm cá nhân (FR-20).<br>2. Mobile App không hiển thị màn hình Dashboard, không hiển thị doanh thu toàn shop, không hiển thị chức năng quản trị. | Login status: 200, Mobile source hasDashboardView: false | **PASS** |
| **TC-FR13-021** | [Mobile Architecture Audit] Kiểm tra mã nguồn Mobile App (`frontend-mobile/App.js`) không gọi endpoint quản trị | EP (Arch) | `EP-FR13-15` | Đọc mã nguồn `frontend-mobile/App.js`. | 1. Quét toàn bộ mã nguồn `App.js` của Mobile.<br>2. Tìm kiếm các lời gọi API đến nhánh `/api/admin/*`. | Mã nguồn Mobile App hoàn toàn không chứa lời gọi nào đến `/api/admin/*`, chỉ gọi các endpoint khách hàng hợp lệ. | callsAdminApi: false. Mobile client hoàn toàn độc lập với API Admin. | **PASS** |
| **TC-FR13-022** | [GUI Formatting FR-21 & FR-23] Định dạng tiền tệ `₫`, phân cách hàng nghìn, tab active và thẻ `<h1>` duy nhất | EP (GUI) | `EP-FR13-17` | Đã đăng nhập Admin vào Web Admin `:5174`. | 1. Mở trang Dashboard.<br>2. Kiểm tra ký hiệu tiền tệ `₫` và dấu phân cách hàng nghìn.<br>3. Kiểm tra highlight tab "Dashboard".<br>4. Đếm số lượng thẻ `<h1>` trên trang. | 1. Doanh thu có định dạng `... ₫` với dấu phân cách hàng nghìn (FR-21).<br>2. Tab "Dashboard" được highlight màu xanh `text-blue-400` (FR-23).<br>3. Trang có đúng 1 thẻ `<h1>` mô tả nội dung theo FR-21. | Currency Format: true, Tab Highlight: true, `<h1>` Tags: 1 | **PASS** |
| **TC-FR13-023** | [Mobile E2E Multi-User] Luồng đa người dùng: Nhiều User đặt hàng từ Mobile $\rightarrow$ Dashboard tổng hợp chính xác theo thời gian thực | EP + BVA | `EP-FR13-13`, `EP-FR13-14` | CSDL có 2 tài khoản User khác nhau (User 1 và User 2). | 1. User 1 đặt đơn 300k từ Mobile $\rightarrow$ giao thành công `delivered`.<br>2. User 2 đặt đơn 500k từ Mobile $\rightarrow$ giao thành công `delivered`.<br>3. User 1 đặt tiếp đơn 200k từ Mobile $\rightarrow$ trạng thái `pending`.<br>4. Quan sát Dashboard. | 1. Tổng số đơn hàng hiển thị `3`.<br>2. Tổng doanh thu hiển thị đúng $300k + 500k =$ `800,000 ₫` (bắt lỗi nếu thành 1,600,000 ₫). | Total Orders: 3, SRS Expected Rev: 800,000 ₫, SUT Actual Rev: 1,600,000 ₫ | **FAIL** |

---

## Step 5: Automated Test Execution Script & Reporting Engine

### 5.1. Kiến trúc Script Kiểm thử Tự động & Lệnh Thực thi

Kịch bản kiểm thử tự động toàn diện đã được phát triển tại [test_fr13.js](test_fr13.js), ánh xạ 1:1 với 23 Test Cases từ `TC-FR13-001` đến `TC-FR13-023`:
- **Tích hợp Liên Phân hệ (Cross-subsystem Integration)**:
  - Mô phỏng chính xác các thao tác tạo đơn hàng Checkout, Hủy đơn từ **Phân hệ Mobile** (`frontend-mobile/App.js`).
  - Kiểm tra đối chiếu logic tính toán client-side trên **Phân hệ Web Admin** (`frontend-admin/src/App.jsx`).
  - Đánh giá khả năng bảo mật và phân quyền trên **Backend API** (`backend/server.js`).
- **Tự động sao lưu & Phục hồi CSDL (Self-protecting & Self-cleaning)**:
  - Tự động sao lưu toàn bộ đơn hàng trước khi chạy kiểm thử.
  - Phục hồi nguyên trạng CSDL SQLite sau khi bộ test hoàn tất.
- **Lệnh chạy kiểm thử**:
  ```bash
  node test-design/FR13/test_fr13.js
  ```
- **Tệp kết quả xuất ra**:
  - Dữ liệu JSON chi tiết: [results_FR13.json](results_FR13.json)
  - Báo cáo Markdown: [REPORT_FR13.md](REPORT_FR13.md)

### 5.2. Tóm tắt Kết quả Thực thi trên SUT

- **Tổng số Test Cases**: `23`
- **Số Test Case ĐẠT (PASS)**: `13`
- **Số Test Case KHÔNG ĐẠT (FAIL)**: `10` (`TC-FR13-006`, `TC-FR13-007`, `TC-FR13-009`, `TC-FR13-010`, `TC-FR13-012`, `TC-FR13-013`, `TC-FR13-014`, `TC-FR13-015`, `TC-FR13-018`, `TC-FR13-023`)
- **Tỷ lệ Đạt (Pass Rate)**: **56.5%**

### 5.3. Các Lỗ Hổng Logic & Điểm Vi Phạm Đặc Tả Trọng Yếu Phát Hiện Được

1. **BUG-FR13-01 (CRITICAL - Nhân đôi Doanh thu trên Dashboard / Business Logic Bug)**:
   - **Vị trí**: `frontend-admin/src/App.jsx` (dòng 218):
     ```javascript
     const totalRevenue = orders.reduce((sum, o) => {
       if (o.status === "delivered") return sum + o.total_amount * 2; // LỖI: Nhân 2!
       return sum;
     }, 0);
     ```
   - **Hậu quả**: Doanh thu hiển thị trên Dashboard bị phóng đại gấp đôi ($2\times$) so với số tiền thực tế thu được từ khách hàng. Bị phát hiện trực diện qua các ca kiểm thử: `TC-FR13-006`, `TC-FR13-007`, `TC-FR13-009`, `TC-FR13-010`, `TC-FR13-012`, `TC-FR13-013`, `TC-FR13-023`.

2. **BUG-FR13-02 (CRITICAL - Rò rỉ Dữ liệu Doanh thu & Đơn hàng cho User thường / Broken Access Control)**:
   - **Vị trí**: `backend/server.js` (dòng 510):
     ```javascript
     app.get("/api/admin/orders", authenticateToken, (req, res) => { ... });
     ```
   - **Hậu quả**: Endpoint chỉ gắn middleware `authenticateToken` mà **không kiểm tra `req.user.role === 'admin'`**. Bất kỳ người dùng nào đăng nhập trên Mobile App (`role = 'user'`) đều có thể gọi API này và lấy được toàn bộ dữ liệu đơn hàng và doanh thu của shop (`TC-FR13-018`), vi phạm nghiêm trọng yêu cầu `FR-12` và `SEC-03`.

3. **BUG-FR13-03 (HIGH - Vi phạm State Machine làm Tăng Doanh thu Trái phép)**:
   - **Vị trí**: `backend/server.js` (dòng 550):
     ```javascript
     if (currentStatus === "canceled" && status === "delivered")
       isValidTransition = true;
     ```
   - **Hậu quả**: Backend cho phép chuyển đổi trái phép đơn hàng đã bị hủy (`canceled`) sang trạng thái đã giao (`delivered`), vi phạm yêu cầu *trạng thái kết thúc không được chuyển sang trạng thái khác* của `FR-10`. Điều này dẫn đến việc đơn hàng đã hủy trên Mobile có thể bị chuyển sang delivered và cộng khống doanh thu vào Dashboard (`TC-FR13-014`).

4. **BUG-FR13-04 (MEDIUM - Trừ lùi Doanh thu khi Gặp Dữ liệu Lỗi)**:
   - **Vị trí**: `frontend-admin/src/App.jsx` (dòng 218):
   - **Hậu quả**: Hàm `reduce()` cộng dồn trực tiếp mà không kiểm tra điều kiện `o.total_amount > 0`. Nếu CSDL có đơn hàng lỗi mang số tiền âm, doanh thu bị trừ lùi bất hợp lý (`TC-FR13-015`).

---