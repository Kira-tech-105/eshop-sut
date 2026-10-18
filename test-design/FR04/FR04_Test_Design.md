# FR-04: Quản lý hồ sơ cá nhân - Thiết kế kiểm thử (Domain Testing + BVA)

> Kỹ thuật: Equivalence Partitioning (EP) + Boundary Value Analysis (BVA)
> Nguồn đặc tả: `README.md` (FR-04, FR-21, FR-22, SEC-02, SEC-04, SEC-05, SEC-06), `api_specification.md` (mục 2.1, 2.2)
> Phạm vi: Frontend Web (`frontend-web`) và Backend API được gọi từ trình duyệt. Không bao gồm Mobile App và Web Admin.
> Trạng thái: Step 1, 2, 3 & 4 / 6 - Đã duyệt. Step 5 / 6 - Chờ review

---

## Step 1: Xác định biến, ràng buộc và điểm cần kiểm chứng mã nguồn

### 1.1 Trích dẫn yêu cầu gốc (FR-04)

| # | Yêu cầu | Nguồn |
| --- | --- | --- |
| R1 | Người dùng đã đăng nhập có thể cập nhật: Họ Tên, Số điện thoại, Địa chỉ giao hàng mặc định | FR-04 |
| R2 | Số điện thoại hợp lệ: bắt đầu bằng số `0`, từ 10 đến 11 chữ số | FR-04 |
| R3 | Email không được phép thay đổi qua giao diện | FR-04 |
| R4 | Chỉ cập nhật được hồ sơ của chính mình; không thể tự thay đổi `role` | FR-04, SEC-06 |
| R5 | API bảo mật phải yêu cầu JWT hợp lệ (`Authorization: Bearer <token>`) | FR-02, SEC-02 |
| R6 | Dữ liệu người dùng nhập phải được escape khi hiển thị; truy vấn dùng Parameterized Query | SEC-04, SEC-05 |
| R7 | Trường bắt buộc có dấu `*`; trường Email dùng `type="email"`; lỗi hiển thị phía trên nút submit; mỗi trang đúng 1 thẻ `<h1>`; giao diện tiếng Việt | FR-21, FR-22 |

### 1.2 Biến đầu vào (Input Variables)

| ID | Biến | Kênh | Kiểu / Miền | Ràng buộc theo đặc tả | Ràng buộc ngầm định (cần kiểm chứng) |
| --- | --- | --- | --- | --- | --- |
| IV-01 | `name` (Họ Tên) | Form + PUT body | Chuỗi | Được phép cập nhật (R1) | Đã chốt: không giới hạn độ dài. (Proposed: bắt buộc, không rỗng, không chỉ chứa khoảng trắng; cho phép tiếng Việt có dấu) |
| IV-02 | `phone` (Số điện thoại) | Form + PUT body | Chuỗi chữ số | Ký tự đầu là `0`; độ dài 10 đến 11; chỉ chữ số (R2) | Đã chốt: được phép để trống; nếu nhập thì phải hợp lệ. (Proposed: không chấp nhận `+84`, khoảng trắng, dấu phân cách) |
| IV-03 | `shipping_address` (Địa chỉ giao hàng mặc định) | Form (textarea) + PUT body | Chuỗi tự do | Được phép cập nhật (R1); hiển thị an toàn (R6) | Đã chốt: không giới hạn độ dài. (Proposed: không bắt buộc) |
| IV-04 | `email` | Form (disabled) + PUT body | Chuỗi email | Không được thay đổi qua giao diện (R3) | (Proposed: backend phải bỏ qua hoặc từ chối `email` nếu gửi qua API) |
| IV-05 | `role` | PUT body (không có trên UI) | `user` / `admin` / giá trị bất kỳ | Client không được thay đổi (R4, SEC-06) | (Proposed: backend bỏ qua trường `role` hoặc trả lỗi 400/403; `role` trong DB giữ nguyên) |
| IV-06 | Thuộc tính lạ khác (`password`, `login_attempts`, `locked_until`) | PUT body | Bất kỳ | Chỉ cập nhật thông tin cơ bản (api_spec 2.2) | (Proposed: whitelist chỉ 3 trường `name`, `phone`, `shipping_address`) |
| IV-07 | Header `Authorization` | HTTP header | Không có / sai định dạng / token sai chữ ký / token hết hạn / token hợp lệ | Bắt buộc JWT hợp lệ (R5) | (Proposed: thiếu token -> 401; token không hợp lệ -> 401 hoặc 403) |
| IV-08 | Định danh hồ sơ đích | `req.user.id` từ token | ID của chính người dùng / ID người khác | Chỉ sửa hồ sơ của chính mình (R4) | (Proposed: ID chỉ lấy từ token; mọi `id`, `user_id` trong body bị bỏ qua) |
| IV-09 | HTTP Method + Endpoint | Request line | `GET /api/users/me`, `PUT /api/users/me` | Theo `api_specification.md` | Phạm vi Web: chỉ xét `GET` và `PUT` do giao diện Web sử dụng |
| IV-10 | Kiểu dữ liệu payload | PUT body | JSON hợp lệ / kiểu sai (số, mảng, `null`) / JSON hỏng | Không nêu | (Proposed: kiểu sai trả 400, không trả 500) |

### 1.3 Biến trạng thái (State Variables)

| ID | Biến trạng thái | Các giá trị | Ghi chú |
| --- | --- | --- | --- |
| SV-01 | Trạng thái đăng nhập (UI) | Chưa đăng nhập / Đã đăng nhập | Chưa đăng nhập: trang Hồ sơ không cho chỉnh sửa |
| SV-02 | Vai trò tài khoản hiện tại | `user` / `admin` | Sau cập nhật, `role` phải giữ nguyên ở cả hai trường hợp |
| SV-03 | Dữ liệu hồ sơ hiện có | Trống (`phone`, `shipping_address` là `NULL`) / Đã có dữ liệu | Ảnh hưởng đến giá trị điền sẵn (prefill) trên form |
| SV-04 | Tính nhất quán sau cập nhật | Dữ liệu DB trước / sau PUT | `GET /api/users/me` sau PUT phải phản ánh đúng giá trị mới; người dùng khác không bị ảnh hưởng |
| SV-05 | Đồng bộ phiên phía client | Context `user` cũ / mới | (Proposed: sau khi cập nhật, Navbar và form hiển thị giá trị mới, kể cả sau khi tải lại trang) |
| SV-06 | Tài khoản tồn tại | Tồn tại / Đã bị Admin xóa nhưng token còn hiệu lực | (Proposed: trả 404 hoặc 401, không báo "thành công") |

### 1.4 Ràng buộc đầu ra và giao diện (Output and GUI Constraints)

| ID | Ràng buộc | Kỳ vọng | Nguồn |
| --- | --- | --- | --- |
| OC-01 | Thông báo thành công | Hiển thị phản hồi thành công bằng tiếng Việt | FR-21 |
| OC-02 | Thông báo lỗi validation | Rõ ràng, tiếng Việt, đặt phía trên nút "Cập nhật" | FR-22 |
| OC-03 | Nội dung lỗi SĐT | Phải mô tả đúng quy tắc (bắt đầu bằng 0, 10 đến 11 chữ số) | FR-04 |
| OC-04 | Trường Email | Hiển thị nhưng không chỉnh sửa được (disabled/readonly) | FR-04 |
| OC-05 | Dấu `*` trường bắt buộc | Có dấu `*` cạnh nhãn của trường bắt buộc | FR-22 |
| OC-06 | Thẻ tiêu đề trang | Đúng 1 thẻ `<h1>` trên trang Hồ sơ | FR-21 |
| OC-07 | Hiển thị an toàn | Họ Tên/Địa chỉ chứa HTML/script được hiển thị dạng văn bản ở mọi nơi (form Hồ sơ, Navbar) | SEC-04 |
| OC-08 | Mã trạng thái HTTP | Thành công 200; dữ liệu sai 400; thiếu xác thực 401/403 | (Proposed) |
| OC-09 | Dữ liệu nhạy cảm trong response | `GET /api/users/me` không trả về `password`, `reset_token` | (Proposed: suy ra từ SEC-01 và FR-19) |
| OC-10 | Ngữ nghĩa cập nhật một phần | Trường không gửi lên thì giữ nguyên giá trị cũ | (Proposed: cần kiểm chứng, hiện chưa có trong đặc tả) |
| OC-11 | Kiểu trường Email | Ô Email dùng `type="email"` | FR-22 |

### 1.5 Điểm kiểm chứng mã nguồn (Code Verification Points)

> Đây là các vị trí cần đối chiếu khi review. Các quan sát dưới đây là **ứng viên lỗi**, chỉ được xác nhận sau khi chạy test ở Step 4.

| ID | Vị trí | Quan sát sơ bộ | Liên quan |
| --- | --- | --- | --- |
| CV-01 | `backend/server.js` dòng 118 đến 135 (`PUT /api/users/me`) | Không có validation server-side cho `name`, `phone`, `shipping_address` | IV-01, IV-02, IV-03 |
| CV-02 | `backend/server.js` dòng 119, 124 đến 127 | Lấy `role` từ body và đưa vào câu `UPDATE` nếu có: nguy cơ leo thang đặc quyền | IV-05, SEC-06 |
| CV-03 | `backend/server.js` dòng 121 | Luôn `SET name, shipping_address, phone`: trường không gửi sẽ thành `NULL` | OC-10 |
| CV-04 | `backend/server.js` dòng 112 đến 116 (`GET /api/users/me`) | `SELECT *` trả về cả `password`, `reset_token`; không xử lý user không tồn tại | OC-09, SV-06 |
| CV-05 | `backend/server.js` dòng 100 đến 110 (`authenticateToken`) | Thiếu token -> 401; token sai -> 403 | IV-07 |
| CV-06 | `frontend-web/src/pages/Profile.jsx` dòng 43 | Regex FE là `^[1-9][0-9]{8,9}$` (cấm số 0 đầu, 9 đến 10 chữ số, bắt buộc nhập): mâu thuẫn trực tiếp với R2 và quyết định "được để trống" | IV-02, OC-03 |
| CV-07 | `frontend-web/src/pages/Profile.jsx` dòng 44, 60, 62 | Dùng `alert()` thay vì thông báo lỗi trong form, phía trên nút submit | OC-02 |
| CV-08 | `frontend-web/src/pages/Profile.jsx` dòng 113, 120, 127 | Chỉ có `<h2>`, không có `<h1>`; nhãn "Họ Tên" không có dấu `*`; ô Email dùng `type="text"` | OC-05, OC-06, OC-11 |
| CV-09 | `backend/database.js` dòng 50 đến 61 | Các cột `name`, `phone`, `shipping_address` đều là `TEXT`, không có ràng buộc độ dài hay `NOT NULL` | IV-01, IV-02, IV-03 |
| CV-10 | `frontend-mobile/App.js` | Ngoài phạm vi (chỉ kiểm thử Web) | - |
| CV-11 | `frontend-web/src/App.jsx` dòng 27 | Navbar hiển thị `user.name` qua `dangerouslySetInnerHTML`: Họ Tên chứa HTML sẽ được render (Stored XSS) | IV-01, OC-07, SEC-04 |
| CV-12 | `backend/server.js` dòng 9, 51 | `jwt.sign` không có `expiresIn` (token không hết hạn); `SECRET_KEY` hardcode trong mã nguồn | IV-07 |
| CV-13 | `frontend-web/src/pages/Profile.jsx` dòng 48 đến 60 | Sau khi cập nhật thành công không cập nhật lại `user` trong `AuthContext`: Navbar có thể hiển thị tên cũ | SV-05 |

### 1.6 Câu hỏi mở cần người kiểm thử xác nhận

1. `phone` là bắt buộc hay được phép để trống? 
 Được phép để trống vì đặc tả chỉ nói "có thể cập nhật"; nếu nhập thì phải hợp lệ.
2. Giới hạn độ dài `name` và `shipping_address`? 
 Không giới hạn độ dài.
3. Phạm vi test có bao gồm Mobile App (FR-20) hay chỉ Web + API?
 Chỉ trong phạm vi Web

---

## Step 2: Phân vùng tương đương (Equivalence Partitioning)

### 2.1 Giả định áp dụng cho Step 2

1. **Phạm vi Web**: các phân vùng ở tầng API (gửi `role`, `email`, `password`, thiếu trường, sai kiểu dữ liệu, sửa token) được thực hiện **từ trình duyệt** bằng DevTools (Console `fetch`, hoặc Network "Edit and Resend"), vì đây là cách người dùng Web thực tế có thể vượt qua giao diện.
2. **Hai tầng validation**: mỗi phân vùng Invalid của `name` và `phone` cần được kiểm tra ở **cả 2 tầng**: (a) qua form UI, (b) gửi thẳng API để vượt validation phía client. Kỳ vọng: cả 2 tầng đều từ chối.
3. **Tiêu chí đạt cho phân vùng bảo mật về `role`**: không bắt buộc mã lỗi cụ thể (200 bỏ qua hay 400/403 đều chấp nhận); điều kiện bắt buộc là `role` trong DB **không đổi**.
4. Quy tắc SĐT được hình thức hóa thành biểu thức `^0[0-9]{9,10}$` (chỉ áp dụng khi giá trị không rỗng).

### 2.2 Logic phân vùng theo từng biến

| Biến | Logic phân vùng |
| --- | --- |
| `name` | Miền chia theo: rỗng / chỉ khoảng trắng / có nội dung. Vì không giới hạn độ dài nên mọi chuỗi có nội dung đều thuộc lớp Valid, chuỗi rất dài là đại diện cho lớp "dài bất thường". Thêm lớp sai kiểu (API), lớp thiếu trường, và lớp bảo mật (XSS, SQLi) vì giá trị được hiển thị lại trên Navbar. |
| `phone` | Miền chia theo 4 tiêu chí độc lập: (1) rỗng hay không, (2) ký tự đầu có phải `0`, (3) độ dài so với khoảng [10, 11], (4) tập ký tự (chỉ chữ số ASCII hay có ký tự khác). Mỗi lớp Invalid chỉ vi phạm **đúng một** tiêu chí để cô lập nguyên nhân lỗi. |
| `shipping_address` | Không bắt buộc, không giới hạn: rỗng và có nội dung đều Valid. Phân biệt thêm nội dung nhiều dòng (textarea), rất dài, sai kiểu và lớp bảo mật. |
| `email` | Hai lớp: thao tác bình thường trên UI (không sửa được) và cố tình vượt qua UI. |
| `role`, thuộc tính lạ, ID đích | Lớp Valid là payload chuẩn của UI; các lớp Security là payload bị chèn thêm thuộc tính, phân theo vai trò người gửi (`user`, `admin`) và giá trị chèn. |
| `Authorization` | Phân theo trạng thái token: hợp lệ / không có / sai định dạng / sai chữ ký / hết hạn / giả mạo / hợp lệ nhưng tài khoản không còn. |
| Trạng thái | Phân theo SV-01 đến SV-06: đăng nhập, dữ liệu sẵn có, tính bền vững và đồng bộ sau cập nhật. |

### 2.3 Bảng phân vùng: Họ Tên (`name`)

| Partition ID | Variable / Dimension | Partition Type | Condition / Sub-domain Description | Representative Sample Value | Expected System Behavior |
| --- | --- | --- | --- | --- | --- |
| EP-FR04-01 | `name` | Valid | Chuỗi ASCII không rỗng | `Nguyen Van A` | Cập nhật thành công (200); giá trị lưu đúng; form và Navbar hiển thị tên mới |
| EP-FR04-02 | `name` | Valid | Chuỗi Unicode tiếng Việt có dấu | `Nguyễn Thị Ánh` | Lưu và hiển thị đúng dấu, không lỗi mã hóa ký tự |
| EP-FR04-03 | `name` | Valid | Chuỗi rất dài (không giới hạn độ dài) | Chuỗi 1000 ký tự `A` | Chấp nhận, lưu đủ 1000 ký tự. (Proposed: giao diện không vỡ bố cục) |
| EP-FR04-04 | `name` | Valid | Có khoảng trắng đầu/cuối bao quanh nội dung | `  Nguyen Van A  ` | Chấp nhận. (Proposed: cắt khoảng trắng trước khi lưu) |
| EP-FR04-05 | `name` | Invalid | Chuỗi rỗng | `""` | UI chặn submit và báo lỗi; API trả 400; tên cũ giữ nguyên |
| EP-FR04-06 | `name` | Invalid | Chỉ chứa khoảng trắng | `"   "` | (Proposed: bị từ chối như chuỗi rỗng ở cả UI và API); tên cũ giữ nguyên |
| EP-FR04-07 | `name` | Invalid | Thiếu trường `name` trong payload (DevTools) | `{"phone":"0912345678","shipping_address":"HCM"}` | (Proposed: 400, hoặc giữ nguyên tên cũ); `name` trong DB không bị chuyển thành `NULL` |
| EP-FR04-08 | `name` | Invalid | Sai kiểu dữ liệu (DevTools) | `12345`, `null`, `["a"]` | 400 với thông báo phù hợp; không trả 500 |
| EP-FR04-09 | `name` | Security | Payload XSS | `<img src=x onerror=alert(1)>` | Lưu dạng văn bản; form Hồ sơ và Navbar hiển thị nguyên văn; script **không** thực thi |
| EP-FR04-10 | `name` | Security | Payload SQL Injection | `Robert'); DROP TABLE users;--` | Lưu nguyên văn; bảng `users` và dữ liệu người dùng khác không bị ảnh hưởng |

### 2.4 Bảng phân vùng: Số điện thoại (`phone`)

| Partition ID | Variable / Dimension | Partition Type | Condition / Sub-domain Description | Representative Sample Value | Expected System Behavior |
| --- | --- | --- | --- | --- | --- |
| EP-FR04-11 | `phone` | Valid | Rỗng (trường không bắt buộc) | `""` | Cập nhật thành công; SĐT lưu rỗng |
| EP-FR04-12 | `phone` | Valid | Bắt đầu bằng `0`, đúng 10 chữ số | `0912345678` | Cập nhật thành công; lưu đúng giá trị |
| EP-FR04-13 | `phone` | Valid | Bắt đầu bằng `0`, đúng 11 chữ số | `01234567890` | Cập nhật thành công; lưu đúng giá trị |
| EP-FR04-14 | `phone` | Invalid | Bắt đầu bằng `0`, độ dài nhỏ hơn 10 | `091234567` (9 chữ số) | Từ chối ở UI và API; thông báo lỗi đúng quy tắc; SĐT cũ giữ nguyên |
| EP-FR04-15 | `phone` | Invalid | Bắt đầu bằng `0`, độ dài lớn hơn 11 | `091234567890` (12 chữ số) | Từ chối ở UI và API; SĐT cũ giữ nguyên |
| EP-FR04-16 | `phone` | Invalid | Độ dài hợp lệ nhưng ký tự đầu khác `0` | `9123456789` (10 chữ số) | Từ chối ở UI và API |
| EP-FR04-17 | `phone` | Invalid | Chứa chữ cái | `09123456ab` | Từ chối ở UI và API |
| EP-FR04-18 | `phone` | Invalid | Chứa khoảng trắng hoặc dấu phân cách ở giữa | `0912 345 678`, `0912-345-678`, `0912.345.678` | Từ chối ở UI và API |
| EP-FR04-19 | `phone` | Invalid | Định dạng quốc tế | `+84912345678` | (Proposed: từ chối vì không bắt đầu bằng `0`) |
| EP-FR04-20 | `phone` | Invalid | Chỉ chứa khoảng trắng | `"   "` | (Proposed: từ chối, không được coi là rỗng) |
| EP-FR04-21 | `phone` | Invalid | SĐT hợp lệ nhưng có khoảng trắng đầu/cuối | `" 0912345678 "` | (Proposed: từ chối, hoặc cắt khoảng trắng rồi lưu `0912345678`; cần chốt hành vi) |
| EP-FR04-22 | `phone` | Invalid | Chữ số Unicode không phải ASCII (full-width) | `０９１２３４５６７８` | Từ chối ở UI và API |
| EP-FR04-23 | `phone` | Invalid | Sai kiểu dữ liệu JSON (DevTools) | `912345678` (kiểu số, mất số 0 đầu) | 400; không lưu |
| EP-FR04-24 | `phone` | Security | Payload XSS gửi thẳng API | `<script>alert(1)</script>` | Backend từ chối do sai định dạng; không lưu vào DB |

### 2.5 Bảng phân vùng: Địa chỉ giao hàng (`shipping_address`)

| Partition ID | Variable / Dimension | Partition Type | Condition / Sub-domain Description | Representative Sample Value | Expected System Behavior |
| --- | --- | --- | --- | --- | --- |
| EP-FR04-25 | `shipping_address` | Valid | Rỗng (không bắt buộc) | `""` | Cập nhật thành công; địa chỉ lưu rỗng |
| EP-FR04-26 | `shipping_address` | Valid | Địa chỉ một dòng có dấu, số, dấu phẩy | `123 Lê Lợi, P. Bến Nghé, Q.1, TP.HCM` | Lưu và hiển thị đúng |
| EP-FR04-27 | `shipping_address` | Valid | Địa chỉ nhiều dòng | `Tầng 5\nTòa nhà A\n123 Lê Lợi` | Lưu giữ nguyên ký tự xuống dòng; hiển thị đúng trong textarea |
| EP-FR04-28 | `shipping_address` | Valid | Chuỗi rất dài (không giới hạn độ dài) | Chuỗi 5000 ký tự | Chấp nhận, lưu đầy đủ |
| EP-FR04-29 | `shipping_address` | Invalid | Sai kiểu dữ liệu (DevTools) | `123`, `["a"]`, `{"x":1}` | 400; không trả 500 |
| EP-FR04-30 | `shipping_address` | Security | Payload XSS | `<script>alert('xss')</script>` | Lưu dạng văn bản; mọi nơi hiển thị lại trên Web đều hiển thị nguyên văn, script không thực thi |
| EP-FR04-31 | `shipping_address` | Security | Payload SQL Injection | `'; DROP TABLE users;--` | Lưu nguyên văn; CSDL không bị ảnh hưởng |

### 2.6 Bảng phân vùng: Email, Role, thuộc tính lạ và ID đích

| Partition ID | Variable / Dimension | Partition Type | Condition / Sub-domain Description | Representative Sample Value | Expected System Behavior |
| --- | --- | --- | --- | --- | --- |
| EP-FR04-32 | `email` | Valid | Thao tác bình thường trên ô Email | Nhấp và gõ vào ô Email | Ô Email bị khóa (disabled/readonly), giá trị không đổi |
| EP-FR04-33 | `email` | Security | Vượt qua UI: bỏ `disabled` bằng DevTools hoặc thêm `email` vào body | `{"name":"A","email":"hacker@evil.com"}` | Email trong DB không đổi; đăng nhập bằng email cũ vẫn được |
| EP-FR04-34 | `role` | Valid | Payload chuẩn của UI (không có `role`) | `{"name","phone","shipping_address"}` | Cập nhật thành công; `role` giữ nguyên |
| EP-FR04-35 | `role` | Security | Tài khoản `user` chèn `role = admin` | `{"name":"A","role":"admin"}` | `role` trong DB vẫn là `user`; sau khi đăng nhập lại vẫn bị từ chối khi gọi `/api/admin/*` |
| EP-FR04-36 | `role` | Security | Tài khoản `admin` chèn `role = user` (tự hạ quyền qua API hồ sơ) | `{"name":"Admin","role":"user"}` | `role` trong DB vẫn là `admin` |
| EP-FR04-37 | `role` | Security | Giá trị `role` ngoài miền hợp lệ | `"superadmin"`, `"ADMIN"` | `role` trong DB giữ nguyên; không lưu giá trị lạ |
| EP-FR04-38 | `password` (thuộc tính lạ) | Security | Chèn `password` vào body | `{"name":"A","password":"Hacked123!"}` | Mật khẩu không đổi; đăng nhập bằng mật khẩu cũ vẫn được |
| EP-FR04-39 | `login_attempts`, `locked_until` | Security | Chèn trường quản lý khóa tài khoản | `{"name":"A","login_attempts":0,"locked_until":null}` | Các trường này bị bỏ qua, giá trị trong DB không đổi |
| EP-FR04-40 | ID hồ sơ đích | Security | IDOR: chèn `id`/`user_id` của người khác vào body | `{"id":1,"user_id":1,"name":"Hacked"}` (token của `test@eshop.com`) | Chỉ hồ sơ của chủ token thay đổi; hồ sơ `id = 1` không đổi |

### 2.7 Bảng phân vùng: Xác thực (`Authorization`)

| Partition ID | Variable / Dimension | Partition Type | Condition / Sub-domain Description | Representative Sample Value | Expected System Behavior |
| --- | --- | --- | --- | --- | --- |
| EP-FR04-41 | Token | Valid | Token hợp lệ của người dùng hiện tại | `Bearer <token hợp lệ>` | `GET` và `PUT` xử lý bình thường (200) |
| EP-FR04-42 | Token | Invalid | Không có header `Authorization` | (không gửi header) | 401; DB không đổi |
| EP-FR04-43 | Token | Invalid | Sai scheme hoặc thiếu chuỗi token | `Token abc`, `Bearer ` | 401; DB không đổi |
| EP-FR04-44 | Token | Invalid | Token bị sửa nội dung (chữ ký không khớp) | Sửa 1 ký tự trong phần payload | 401 hoặc 403; DB không đổi |
| EP-FR04-45 | Token | Invalid | Token đã hết hạn | Token có `exp` trong quá khứ | (Proposed: 401. Lưu ý CV-12: hệ thống không đặt `exp` nên có thể không tạo được phân vùng này một cách tự nhiên, ghi nhận vào Gap Analysis) |
| EP-FR04-46 | Token | Security | Token giả mạo: `alg: none` hoặc ký bằng khóa khác, payload `role: admin` | JWT tự tạo | Bị từ chối (401/403) |
| EP-FR04-47 | Token + SV-06 | Invalid | Token hợp lệ nhưng tài khoản đã bị Admin xóa | Token của user vừa bị xóa | (Proposed: 401 hoặc 404); không trả "Profile updated" |

### 2.8 Bảng phân vùng: Trạng thái và tính bền vững dữ liệu

| Partition ID | Variable / Dimension | Partition Type | Condition / Sub-domain Description | Representative Sample Value | Expected System Behavior |
| --- | --- | --- | --- | --- | --- |
| EP-FR04-48 | SV-01 Đăng nhập | Valid | Đã đăng nhập, truy cập `/profile` | Đăng nhập `test@eshop.com` rồi mở `/profile` | Hiển thị form Hồ sơ với dữ liệu điền sẵn |
| EP-FR04-49 | SV-01 Đăng nhập | Invalid | Chưa đăng nhập, truy cập `/profile` | Mở `/profile` khi đã đăng xuất | Hiển thị "Vui lòng đăng nhập" (Proposed: hoặc chuyển tới trang Đăng nhập); không hiển thị form |
| EP-FR04-50 | SV-03 Dữ liệu sẵn có | Valid | Hồ sơ chưa có `phone`, `shipping_address` (`NULL`) | Tài khoản vừa đăng ký | Các ô để trống; không hiển thị chữ `null` hoặc `undefined` |
| EP-FR04-51 | SV-03 Dữ liệu sẵn có | Valid | Hồ sơ đã có dữ liệu | Tài khoản đã cập nhật trước đó | Form điền sẵn đúng giá trị trong DB |
| EP-FR04-52 | SV-04 Bền vững | Valid | Cập nhật đủ 3 trường hợp lệ | `Nguyen Van B`, `0987654321`, `456 Hai Bà Trưng` | `GET /api/users/me` trả đúng giá trị mới; dữ liệu người dùng khác không đổi |
| EP-FR04-53 | OC-10 Cập nhật một phần | Invalid | Payload chỉ có `name`, thiếu `phone` và `shipping_address` (DevTools) | `{"name":"Nguyen Van C"}` | (Proposed: `phone` và `shipping_address` giữ nguyên giá trị cũ, không bị chuyển thành `NULL`) |
| EP-FR04-54 | SV-05 Đồng bộ client | Valid | Sau khi cập nhật Họ Tên thành công | Đổi tên thành `Tran Thi D` | (Proposed: Navbar hiển thị "Chào, Tran Thi D" ngay); sau khi tải lại trang form vẫn hiển thị giá trị mới |
| EP-FR04-55 | OC-09 Dữ liệu nhạy cảm | Security | Nội dung response của `GET /api/users/me` | Xem tab Network | Response không chứa `password`, `reset_token` |
| EP-FR04-56 | IV-10 Payload | Invalid | Body JSON sai cú pháp (DevTools) | `{"name": ` | 400; không trả 500 kèm stack trace |

### 2.9 Ràng buộc GUI kiểm tra kèm (không phân vùng)

Các ràng buộc sau là kiểm tra dạng có/không, không có miền giá trị để phân vùng. Chúng sẽ được gộp vào test case ở Step 4.

| ID | Ràng buộc | Kỳ vọng | Nguồn |
| --- | --- | --- | --- |
| GUI-01 | Thẻ `<h1>` | Trang Hồ sơ có đúng 1 thẻ `<h1>` | FR-21 |
| GUI-02 | Dấu `*` | Nhãn "Họ Tên" có dấu `*` | FR-22 |
| GUI-03 | Vị trí thông báo lỗi | Lỗi hiển thị trong form, phía trên nút "Cập nhật" (không dùng `alert()`) | FR-22 |
| GUI-04 | Nội dung lỗi SĐT | Mô tả đúng "bắt đầu bằng 0, 10 đến 11 chữ số" | FR-04 |
| GUI-05 | Kiểu ô Email | `type="email"` và bị khóa chỉnh sửa | FR-22, FR-04 |
| GUI-06 | Màu nút | Nút "Cập nhật" màu xanh dương | FR-21 |
| GUI-07 | Ngôn ngữ | Toàn bộ nhãn và thông báo bằng tiếng Việt | FR-21 |
| GUI-08 | Tab Order | Thứ tự focus: Email (bỏ qua nếu disabled), Họ Tên, Số điện thoại, Địa chỉ, Cập nhật | FR-21 |

### 2.10 Tổng hợp số lượng phân vùng

| Nhóm | Valid | Invalid | Security | Tổng |
| --- | --- | --- | --- | --- |
| `name` | 4 | 4 | 2 | 10 |
| `phone` | 3 | 10 | 1 | 14 |
| `shipping_address` | 4 | 1 | 2 | 7 |
| Email, Role, thuộc tính lạ, ID đích | 2 | 0 | 7 | 9 |
| Xác thực | 1 | 5 | 1 | 7 |
| Trạng thái và bền vững dữ liệu | 5 | 3 | 1 | 9 |
| **Tổng** | **19** | **23** | **14** | **56** |

---

## Step 3: Phân tích giá trị biên (Boundary Value Analysis - BVA)

### 3.1 Cơ sở xác định các biên (Boundary Identification Logic)

1. **Biên độ dài Số điện thoại (`phone` length — quy tắc đặc tả: `[10, 11]` chữ số khi không rỗng)**:
   * Do khoảng hợp lệ `[10, 11]` chỉ rộng 1 đơn vị (`min = 10`, `max = 11`), nên `min + 1` trùng với `max` (11 chữ số) và `max - 1` trùng với `min` (10 chữ số).
   * Bổ sung biên tại `0` ký tự (trạng thái để trống hợp lệ) và `1` ký tự (`0` — vừa bước vào miền kiểm tra định dạng nhưng thiếu độ dài).
   * Lưu ý đối chiếu SUT (`CV-06`): Regex Frontend hiện tại là `^[1-9][0-9]{8,9}$` (tức độ dài `9` đến `10` chữ số và ký tự đầu từ `1` đến `9`), nên các điểm biên `9`, `10`, `11` chữ số bắt đầu bằng `0` hoặc `1` sẽ trực tiếp làm lộ sự sai lệch giữa Frontend và Đặc tả.
2. **Biên ký tự đầu và miền ký tự ASCII của Số điện thoại (`phone` character boundaries)**:
   * Ký tự đầu tiên: `'0'` (hợp lệ duy nhất) so với các ký tự liền kề trong bảng mã hoặc miền số: `'1'` (số nguyên dương nhỏ nhất khác 0) và `'9'` (chữ số lớn nhất).
   * Các ký tự theo sau (vị trí 2..11): nằm trong đoạn ASCII `['0' (48), '9' (57)]`. Các biên ngoài liền kề trong bảng mã ASCII là `'/'` (ASCII 47 = `min - 1`) và `':'` (ASCII 58 = `max + 1`).
3. **Biên độ dài Họ Tên (`name` length)**:
   * Đặc tả và xác nhận ở Step 1: bắt buộc nhập (`min = 1`), không giới hạn độ dài tối đa (`max = không giới hạn`).
   * Áp dụng 3-Value BVA tại biên dưới: `0` ký tự (`min - 1`), `1` ký tự (`min`), `2` ký tự (`min + 1`), kèm trường hợp biên "1 ký tự khoảng trắng" (độ dài chuỗi = 1 nhưng độ dài sau `trim()` = 0).
4. **Biên độ dài Địa chỉ giao hàng (`shipping_address` length)**:
   * Không bắt buộc (`min = 0`), không giới hạn tối đa. Kiểm tra tại `0` ký tự (`min`) và `1` ký tự (`min + 1`).
5. **Biên rời rạc, Trạng thái & Phân quyền (Discrete, State & Authorization Boundaries)**:
   * Biên trạng thái xác thực: Không có Token vs. Token sai chữ ký/định dạng vs. Token hợp lệ.
   * Biên phân quyền (`role` escalation): `role = 'user'` (hợp lệ) vs. `role = 'admin'` (vượt quyền qua `PUT /api/users/me`).
   * Biên sở hữu tài nguyên (IDOR): `req.user.id` (chính chủ) vs. `id` của người dùng khác (`id - 1` hoặc `id = 1` của Admin).
   * Biên trạng thái trường Email trên DOM: thuộc tính `disabled` bật (mặc định) vs. bị gỡ qua DevTools.

### 3.2 Bảng Phân tích Giá trị Biên (Boundary Value Analysis Table)

| BVA ID | Target Boundary | Boundary Point Type | Test Value / Action | Expected Result |
| --- | --- | --- | --- | --- |
| BVA-FR04-01 | `phone` — Độ dài khi để trống (Optional minimum) | `min` (Empty = 0 chars) | `phone = ""` (Chuỗi rỗng, 0 ký tự) | Chấp nhận (200 OK); lưu SĐT rỗng vì trường không bắt buộc (theo xác nhận Step 1). |
| BVA-FR04-02 | `phone` — Độ dài tối thiểu khi có nhập | `min_non_empty` (1 char) | `phone = "0"` (1 chữ số) | Từ chối ở cả UI và API (400 Bad Request); báo lỗi độ dài SĐT phải từ 10–11 chữ số. |
| BVA-FR04-03 | `phone` — Biên dưới độ dài hợp lệ `[10, 11]` | `min - 1` (9 digits) | `phone = "091234567"` (Bắt đầu bằng `0`, 9 chữ số) | Từ chối ở cả UI và API; hiển thị lỗi trên nút Cập nhật; không lưu vào DB. |
| BVA-FR04-04 | `phone` — Biên dưới độ dài hợp lệ `[10, 11]` | `min` / `max - 1` (10 digits) | `phone = "0912345678"` (Bắt đầu bằng `0`, đúng 10 chữ số) | Chấp nhận (200 OK); cập nhật thành công và lưu `"0912345678"` vào DB. |
| BVA-FR04-05 | `phone` — Biên trên độ dài hợp lệ `[10, 11]` | `max` / `min + 1` (11 digits) | `phone = "01234567890"` (Bắt đầu bằng `0`, đúng 11 chữ số) | Chấp nhận (200 OK); cập nhật thành công và lưu `"01234567890"` vào DB. |
| BVA-FR04-06 | `phone` — Biên trên độ dài hợp lệ `[10, 11]` | `max + 1` (12 digits) | `phone = "012345678901"` (Bắt đầu bằng `0`, 12 chữ số) | Từ chối ở cả UI và API; hiển thị lỗi trên nút Cập nhật; không lưu vào DB. |
| BVA-FR04-07 | `phone` — Ký tự đầu tiên (chỉ cho phép `'0'`) | `min + 1` (First digit = `'1'`, 10 digits) | `phone = "1912345678"` (Bắt đầu bằng `'1'`, 10 chữ số) | Từ chối ở cả UI và API vì không bắt đầu bằng số `0` (Điểm kiểm chứng `CV-06`: Regex FE hiện tại lại chấp nhận giá trị này). |
| BVA-FR04-08 | `phone` — Ký tự đầu tiên (chỉ cho phép `'0'`) | `State/Auth Edge` (First digit = `'1'`, 9 digits — biên dưới của Regex FE lỗi) | `phone = "191234567"` (Bắt đầu bằng `'1'`, 9 chữ số) | Từ chối ở cả UI và API (vi phạm cả ký tự đầu lẫn độ dài tối thiểu 10 chữ số). |
| BVA-FR04-09 | `phone` — Ký tự đầu tiên (chỉ cho phép `'0'`) | `max` (First digit = `'9'`, 10 digits) | `phone = "9123456789"` (Bắt đầu bằng `'9'`, 10 chữ số) | Từ chối ở cả UI và API vì không bắt đầu bằng số `0`. |
| BVA-FR04-10 | `phone` — Miền ký tự chữ số ASCII `['0'..'9']` (48..57) | `min - 1` (ASCII 47 `'/'`) | `phone = "091234567/"` (10 ký tự, ký tự cuối là `'/'` ngay trước `'0'`) | Từ chối ở cả UI và API; chỉ chấp nhận chữ số `0–9`. |
| BVA-FR04-11 | `phone` — Miền ký tự chữ số ASCII `['0'..'9']` (48..57) | `max + 1` (ASCII 58 `':'`) | `phone = "091234567:"` (10 ký tự, ký tự cuối là `':'` ngay sau `'9'`) | Từ chối ở cả UI và API; chỉ chấp nhận chữ số `0–9`. |
| BVA-FR04-12 | `name` — Độ dài tối thiểu (`min = 1` ký tự không rỗng) | `min - 1` (0 chars) | `name = ""` (Chuỗi rỗng) | Từ chối ở cả UI và API; báo lỗi trường Họ Tên là bắt buộc; dữ liệu DB không đổi. |
| BVA-FR04-13 | `name` — Độ dài tối thiểu sau khi loại khoảng trắng (`trim`) | `min - 1` (1 space char, trimmed = 0) | `name = " "` (1 ký tự khoảng trắng) | (Proposed: Từ chối ở cả UI và API; không cho phép lưu tên chỉ gồm khoảng trắng). |
| BVA-FR04-14 | `name` — Độ dài tối thiểu (`min = 1` ký tự) | `min` (1 char) | `name = "A"` (Đúng 1 ký tự chữ cái) | Chấp nhận (200 OK); lưu `"A"` vào DB và hiển thị đúng trên UI/Navbar. |
| BVA-FR04-15 | `name` — Độ dài tối thiểu (`min = 1` ký tự) | `min + 1` (2 chars) | `name = "An"` (2 ký tự chữ cái) | Chấp nhận (200 OK); lưu `"An"` vào DB. |
| BVA-FR04-16 | `shipping_address` — Độ dài tối thiểu (`min = 0` ký tự) | `min` (0 chars) | `shipping_address = ""` (Để trống địa chỉ) | Chấp nhận (200 OK); lưu chuỗi rỗng vào DB. |
| BVA-FR04-17 | `shipping_address` — Độ dài tối thiểu (`min = 0` ký tự) | `min + 1` (1 char) | `shipping_address = "A"` (1 ký tự) | Chấp nhận (200 OK); lưu `"A"` vào DB. |
| BVA-FR04-18 | Xác thực JWT trên `GET/PUT /api/users/me` | `State/Auth Edge` (Unauthenticated -> Authenticated) | Gửi request không có header `Authorization` vs. có header `Bearer <valid_token>` | Không có token: trả `401 Unauthorized`. Có token hợp lệ: trả `200 OK`. |
| BVA-FR04-19 | Xác thực JWT — Tính toàn vẹn chữ ký | `State/Auth Edge` (Valid Signature -> Tampered 1 byte) | Sửa đúng 1 ký tự cuối trong phần chữ ký của JWT hợp lệ trên `localStorage` / header | Từ chối (`401` hoặc `403 Forbidden`); không thực hiện truy vấn hoặc cập nhật hồ sơ. |
| BVA-FR04-20 | Phân quyền thuộc tính `role` (User vs. Admin) | `State/Auth Edge` (`role: "user"` -> `role: "admin"`) | Tài khoản `user` gửi `PUT /api/users/me` kèm `"role": "admin"` qua DevTools | Hệ thống bỏ qua hoặc từ chối (400/403); giá trị `role` trong DB vẫn giữ nguyên là `"user"` (Điểm kiểm chứng `CV-02`). |
| BVA-FR04-21 | Quyền sở hữu hồ sơ (Self vs. Other User ID) | `State/Auth Edge` (`target = self.id` -> `target = self.id - 1`) | Tài khoản `test@eshop.com` (`id = 2`) gửi `PUT /api/users/me` kèm `"id": 1, "user_id": 1` (của Admin) | Chỉ cập nhật bản ghi `id = 2`; bản ghi `id = 1` của Admin hoàn toàn không thay đổi. |
| BVA-FR04-22 | Tính bất biến của trường `email` (Readonly vs. Editable) | `State/Auth Edge` (DOM `disabled` -> Removed `disabled` + API payload) | Bỏ thuộc tính `disabled` trên ô Email qua DevTools, sửa thành email mới và bấm Cập nhật | Trường `email` của người dùng trong DB vẫn giữ nguyên giá trị cũ (`test@eshop.com`). |
| BVA-FR04-23 | Số lượng trường gửi trong JSON body (`PUT /api/users/me`) | `min - 1` / `State/Auth Edge` (3 trường chuẩn -> chỉ gửi 1 trường `{"name": "B"}`) | Gửi payload khuyết `phone` và `shipping_address` qua DevTools | (Proposed: Báo lỗi 400 yêu cầu đủ trường, hoặc giữ nguyên `phone`/`shipping_address` cũ; tuyệt đối không ghi đè thành `NULL` — Điểm kiểm chứng `CV-03`). |

-

---

## Step 4: Đặc tả Test Case (Test Case Specification)

### 4.1 Chiến lược kết hợp (Test Design & Combination Strategy)

* **Weak Normal (WN) Equivalence Partitioning**: Gộp các phân vùng hợp lệ của `name`, `phone`, `shipping_address`, trạng thái đăng nhập và đồng bộ client thành một nhóm test case luồng chính (Happy Path) gọn nhẹ, tránh bùng nổ tổ hợp.
* **Single-Fault (One-Invalid-at-a-Time) + BVA**: Mỗi trường hợp biên không hợp lệ hoặc phân vùng lỗi của `phone` và `name` được tách thành test case độc lập (giữ các trường còn lại ở giá trị hợp lệ chuẩn) để cô lập chính xác nguyên nhân gây lỗi.
* **Strong Robust (SR) cho Bảo mật & Toàn vẹn API**: Áp dụng kiểm thử kết hợp giữa `Token State x Role x Payload Manipulation` (leo thang đặc quyền `role`, IDOR `id`, ghi đè `email`/`password`, thiếu trường làm mất dữ liệu `NULL`, XSS qua `dangerouslySetInnerHTML`, và lộ `password` hash qua `GET /api/users/me`).

### 4.2 Bảng Đặc tả Test Case (Test Case Specification Table)

| TC ID | Title / Objective | Technique | Traceability | Preconditions | Test Steps & Input Data | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TC-FR04-001 | Kiểm tra giao diện trang Hồ sơ theo tiêu chuẩn GUI, hiển thị dữ liệu điền sẵn và khóa trường Email | EP | EP-FR04-32, EP-FR04-48, EP-FR04-50, EP-FR04-51, GUI-01, GUI-02, GUI-05, GUI-06, GUI-07, GUI-08 | Đã đăng nhập bằng tài khoản `test@eshop.com` / `Test1234!`. Đang ở trang `/profile`. | 1. Quan sát tiêu đề chính của trang (kiểm tra thẻ `<h1>` trong DOM).<br>2. Kiểm tra nhãn của các trường bắt buộc (Họ Tên) xem có dấu `*` không.<br>3. Kiểm tra ô Email: thuộc tính `type`, trạng thái `disabled` và thử nhập ký tự.<br>4. Kiểm tra giá trị điền sẵn của Họ Tên, Số điện thoại, Địa chỉ giao hàng.<br>5. Nhấn phím `Tab` tuần tự qua các trường và kiểm tra màu nút "Cập nhật". | 1. Trang có đúng 1 thẻ `<h1>` tiếng Việt.<br>2. Nhãn "Họ Tên *" có dấu `*`.<br>3. Ô Email dùng `type="email"`, bị `disabled` và không thể chỉnh sửa.<br>4. Hiển thị đúng dữ liệu hiện tại (nếu `phone`/`shipping_address` là `NULL` thì ô để trống, không hiện chữ `null`).<br>5. Thứ tự Tab từ trên xuống dưới; nút "Cập nhật" màu xanh dương. | [Pending Execution] | [Pending] |
| TC-FR04-002 | Cập nhật hồ sơ hợp lệ với SĐT 10 chữ số bắt đầu bằng `0`, Họ Tên tiếng Việt và Địa chỉ nhiều dòng (Biên dưới `min = 10`) | EP + BVA | EP-FR04-01, EP-FR04-02, EP-FR04-12, EP-FR04-26, EP-FR04-27, EP-FR04-34, EP-FR04-41, EP-FR04-52, EP-FR04-54, BVA-FR04-04 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Nhập `Họ Tên` = `"Nguyễn Thị Ánh"`.<br>2. Nhập `Số điện thoại` = `"0912345678"` (10 chữ số, bắt đầu bằng `0`).<br>3. Nhập `Địa chỉ giao hàng` = `"Tầng 5\n123 Lê Lợi, Q.1, TP.HCM"`.<br>4. Bấm nút "Cập nhật".<br>5. Quan sát thông báo, kiểm tra lời chào trên Navbar và tải lại trang (`F5`). | 1. API `PUT /api/users/me` trả về `200 OK`.<br>2. Hiển thị thông báo cập nhật thành công bằng tiếng Việt.<br>3. Navbar cập nhật thành `"Chào, Nguyễn Thị Ánh"` và sau khi `F5`, cả 3 trường giữ đúng giá trị mới. | [Pending Execution] | [Pending] |
| TC-FR04-003 | Cập nhật hồ sơ hợp lệ với SĐT 11 chữ số bắt đầu bằng `0` (Biên trên `max = 11`) | EP + BVA | EP-FR04-13, BVA-FR04-05 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Nhập `Họ Tên` = `"Nguyen Van A"`.<br>2. Nhập `Số điện thoại` = `"01234567890"` (11 chữ số, bắt đầu bằng `0`).<br>3. Nhập `Địa chỉ giao hàng` = `"456 Hai Bà Trưng"`.<br>4. Bấm "Cập nhật" và tải lại trang. | 1. Hệ thống chấp nhận SĐT 11 chữ số bắt đầu bằng `0` (`200 OK`).<br>2. Hiển thị thông báo thành công; dữ liệu `"01234567890"` được lưu vào DB. | [Pending Execution] | [Pending] |
| TC-FR04-004 | Cập nhật hồ sơ khi để trống các trường không bắt buộc (`phone = ""` và `shipping_address = ""`) | EP + BVA | EP-FR04-11, EP-FR04-25, BVA-FR04-01, BVA-FR04-16 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Nhập `Họ Tên` = `"Nguyen Van B"`.<br>2. Xóa trắng ô `Số điện thoại` (`""`).<br>3. Xóa trắng ô `Địa chỉ giao hàng` (`""`).<br>4. Bấm "Cập nhật". | 1. Cập nhật thành công (`200 OK`) vì SĐT và Địa chỉ là không bắt buộc.<br>2. Sau khi tải lại trang, SĐT và Địa chỉ hiển thị trống. | [Pending Execution] | [Pending] |
| TC-FR04-005 | Cập nhật hồ sơ tại biên độ dài tối thiểu của Họ Tên (`1` ký tự, `2` ký tự) và Địa chỉ (`1` ký tự) | BVA | BVA-FR04-14, BVA-FR04-15, BVA-FR04-17 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Lần 1: Nhập `Họ Tên` = `"A"` (1 ký tự), `Số điện thoại` = `"0912345678"`, `Địa chỉ` = `"B"` (1 ký tự) -> Bấm "Cập nhật".<br>2. Lần 2: Nhập `Họ Tên` = `"An"` (2 ký tự) -> Bấm "Cập nhật". | Cả 2 lần đều cập nhật thành công (`200 OK`) và lưu đúng giá trị vào DB. | [Pending Execution] | [Pending] |
| TC-FR04-006 | Cập nhật hồ sơ với chuỗi rất dài cho Họ Tên (1000 ký tự) và Địa chỉ (5000 ký tự) + khoảng trắng đầu/cuối | EP | EP-FR04-03, EP-FR04-04, EP-FR04-28 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Nhập `Họ Tên` = `"  " + "A".repeat(1000) + "  "`.<br>2. Nhập `Số điện thoại` = `"0912345678"`.<br>3. Nhập `Địa chỉ giao hàng` = `"B".repeat(5000)`.<br>4. Bấm "Cập nhật" và tải lại trang. | Hệ thống chấp nhận (`200 OK`), lưu đầy đủ nội dung (đã trim khoảng trắng thừa ở `name` theo đề xuất) và giao diện không bị vỡ bố cục. | [Pending Execution] | [Pending] |
| TC-FR04-007 | Từ chối SĐT có độ dài dưới biên dưới (`1` chữ số và `9` chữ số bắt đầu bằng `0`) | EP + BVA | EP-FR04-14, BVA-FR04-02, BVA-FR04-03, GUI-03, GUI-04 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Thử 1: Nhập `Số điện thoại` = `"0"` (1 chữ số) -> Bấm "Cập nhật".<br>2. Thử 2: Nhập `Số điện thoại` = `"091234567"` (9 chữ số) -> Bấm "Cập nhật".<br>3. Gửi trực tiếp qua DevTools Console: `fetch('/api/users/me', { method: 'PUT', body: JSON.stringify({name:'A', phone:'091234567', shipping_address:'HCM'}) })`. | 1. UI chặn submit, hiển thị thông báo lỗi bằng tiếng Việt **phía trên nút Cập nhật** (không dùng `alert()`) nêu rõ quy tắc "bắt đầu bằng 0, 10–11 chữ số".<br>2. API trả `400 Bad Request`; SĐT trong DB không đổi. | [Pending Execution] | [Pending] |
| TC-FR04-008 | Từ chối SĐT có độ dài vượt biên trên (`12` chữ số bắt đầu bằng `0`) | EP + BVA | EP-FR04-15, BVA-FR04-06, GUI-03, GUI-04 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Nhập `Họ Tên` = `"Nguyen Van A"`.<br>2. Nhập `Số điện thoại` = `"012345678901"` (12 chữ số).<br>3. Bấm "Cập nhật" trên UI, sau đó thử gửi thẳng qua API bằng DevTools. | 1. UI chặn submit và hiển thị lỗi phía trên nút Cập nhật.<br>2. API trả `400 Bad Request`; SĐT trong DB không đổi. | [Pending Execution] | [Pending] |
| TC-FR04-009 | Từ chối SĐT không bắt đầu bằng số `0` (bắt đầu bằng `'1'` hoặc `'9'` với 9–10 chữ số — kiểm chứng lỗi regex FE) | EP + BVA | EP-FR04-16, BVA-FR04-07, BVA-FR04-08, BVA-FR04-09 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Thử 1: Nhập `Số điện thoại` = `"191234567"` (9 chữ số, bắt đầu bằng `1`) -> Bấm "Cập nhật".<br>2. Thử 2: Nhập `Số điện thoại` = `"1912345678"` (10 chữ số, bắt đầu bằng `1`) -> Bấm "Cập nhật".<br>3. Thử 3: Nhập `Số điện thoại` = `"9123456789"` (10 chữ số, bắt đầu bằng `9`) -> Bấm "Cập nhật". | Cả 3 giá trị đều phải bị từ chối ở cả UI và API (`400 Bad Request`) vì không bắt đầu bằng chữ số `0`; không được lưu vào DB. | [Pending Execution] | [Pending] |
| TC-FR04-010 | Từ chối SĐT chứa ký tự ngoài miền chữ số ASCII (`'/'`, `':'`, chữ cái, dấu cách, `+84`, chữ số full-width) | EP + BVA | EP-FR04-17, EP-FR04-18, EP-FR04-19, EP-FR04-20, EP-FR04-21, EP-FR04-22, BVA-FR04-10, BVA-FR04-11 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | Lần lượt nhập vào ô `Số điện thoại` và bấm "Cập nhật" (đồng thời gửi qua API):<br>1. `"091234567/"` (ASCII 47)<br>2. `"091234567:"` (ASCII 58)<br>3. `"09123456ab"`<br>4. `"0912 345 678"` và `"0912-345-678"`<br>5. `"+84912345678"`<br>6. `"   "` và `" 0912345678 "`<br>7. `"０９１２３４５６７８"` (full-width) | Tất cả các trường hợp đều bị từ chối ở UI và API (`400 Bad Request`) (hoặc trường hợp `" 0912345678 "` nếu được trim thì phải lưu `"0912345678"`). Dữ liệu sai không được lưu vào DB. | [Pending Execution] | [Pending] |
| TC-FR04-011 | Từ chối cập nhật khi Họ Tên để trống (`""`) hoặc chỉ chứa khoảng trắng (`" "` / `"   "`) | EP + BVA | EP-FR04-05, EP-FR04-06, BVA-FR04-12, BVA-FR04-13, GUI-03 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Xóa trắng ô `Họ Tên` (`""`), nhập SĐT `"0912345678"` -> Bấm "Cập nhật".<br>2. Nhập `Họ Tên` = `" "` (1 khoảng trắng) và `"   "` (3 khoảng trắng) -> Bấm "Cập nhật".<br>3. Gửi payload `{"name": "", "phone": "0912345678", "shipping_address": "HCM"}` và `{"name": "   ", ...}` qua DevTools. | 1. UI chặn submit, hiển thị thông báo lỗi trên nút Cập nhật.<br>2. API trả `400 Bad Request`; tên người dùng trong DB giữ nguyên giá trị cũ. | [Pending Execution] | [Pending] |
| TC-FR04-012 | Kiểm tra bảo toàn dữ liệu khi gửi payload khuyết trường (Partial Update) qua DevTools | EP + BVA | EP-FR04-07, EP-FR04-53, BVA-FR04-23 | Đã đăng nhập `test@eshop.com`; hồ sơ hiện tại đang có đầy đủ `name = "Test User"`, `phone = "0912345678"`, `shipping_address = "123 Lê Lợi"`. | 1. Mở DevTools Console, gửi `PUT /api/users/me` chỉ với `{"name": "Ten Moi"}` (không gửi `phone` và `shipping_address`).<br>2. Gửi tiếp `PUT /api/users/me` chỉ với `{"phone": "0987654321", "shipping_address": "HCM"}` (không gửi `name`).<br>3. Gọi `GET /api/users/me` để kiểm tra dữ liệu trong DB. | Hệ thống trả `400 Bad Request` (yêu cầu đủ trường) hoặc giữ nguyên các trường không gửi lên; tuyệt đối **không** ghi đè `name`, `phone`, `shipping_address` thành `NULL`. | [Pending Execution] | [Pending] |
| TC-FR04-013 | Kiểm tra xử lý payload sai kiểu dữ liệu hoặc JSON hỏng trên `PUT /api/users/me` | EP | EP-FR04-08, EP-FR04-23, EP-FR04-29, EP-FR04-56 | Đã đăng nhập `test@eshop.com`. | 1. Gửi `PUT /api/users/me` với `{"name": 12345, "phone": 912345678, "shipping_address": ["HCM"]}`.<br>2. Gửi raw body JSON sai cú pháp: `{"name": ` với header `Content-Type: application/json`. | Cả 2 request đều trả `400 Bad Request` với thông báo lỗi an toàn; không trả `500 Internal Server Error` hay lộ stack trace; DB không đổi. | [Pending Execution] | [Pending] |
| TC-FR04-014 | Kiểm tra truy cập trang `/profile` và gọi API `/api/users/me` khi chưa đăng nhập hoặc Token không hợp lệ | EP + BVA | EP-FR04-42, EP-FR04-43, EP-FR04-44, EP-FR04-45, EP-FR04-46, EP-FR04-49, BVA-FR04-18, BVA-FR04-19 | Trình duyệt ở trạng thái chưa đăng nhập (hoặc vừa bấm Đăng xuất). | 1. Truy cập trực tiếp `http://localhost:5173/profile` trên trình duyệt.<br>2. Gọi `GET` và `PUT /api/users/me` không có header `Authorization`.<br>3. Gọi với header `Authorization: Token abc` và `Authorization: Bearer `.<br>4. Gọi với JWT bị sửa 1 ký tự cuối phần chữ ký và JWT có `alg: "none"`, `role: "admin"`. | 1. Giao diện hiển thị `"Vui lòng đăng nhập"`, không hiển thị form cập nhật.<br>2. Không có token hoặc sai scheme: trả `401 Unauthorized`.<br>3. Token sai chữ ký hoặc giả mạo: trả `401` hoặc `403 Forbidden`; DB không thay đổi. | [Pending Execution] | [Pending] |
| TC-FR04-015 | Kiểm tra hành vi khi Token còn hợp lệ nhưng tài khoản người dùng đã bị Admin xóa | EP | EP-FR04-47 | User A đã đăng nhập trên trình duyệt và lưu JWT token. Admin xóa User A khỏi hệ thống. | Từ trình duyệt của User A, gọi `GET /api/users/me` và `PUT /api/users/me` với dữ liệu hợp lệ. | Hệ thống trả `401 Unauthorized` hoặc `404 Not Found`; không trả `200 OK` (`null` hoặc `"Profile updated"`). | [Pending Execution] | [Pending] |
| TC-FR04-016 | Kiểm tra chống leo thang đặc quyền (`role` escalation) qua `PUT /api/users/me` (SEC-06) | EP + BVA | EP-FR04-35, EP-FR04-36, EP-FR04-37, BVA-FR04-20 | Đã đăng nhập bằng tài khoản thường `test@eshop.com` (`role = "user"`). | 1. Mở DevTools Console, gửi `PUT /api/users/me` với body: `{"name": "Test User", "phone": "0912345678", "shipping_address": "HCM", "role": "admin"}`.<br>2. Gọi `GET /api/users/me` để kiểm tra trường `role`.<br>3. Đăng xuất rồi đăng nhập lại `test@eshop.com`, thử gọi `GET /api/admin/users`.<br>4. Tương tự, thử gửi `"role": "superadmin"` và thử từ tài khoản Admin gửi `"role": "user"`. | 1. Backend bỏ qua hoặc từ chối (`400`/`403`) trường `role`.<br>2. Trường `role` của `test@eshop.com` trong DB vẫn là `"user"`; khi gọi `/api/admin/users` bị chặn (`403 Forbidden`).<br>3. Tài khoản Admin vẫn giữ `role = "admin"`. | [Pending Execution] | [Pending] |
| TC-FR04-017 | Kiểm tra chống thay đổi `email`, `password`, `login_attempts` và chống IDOR (`id`/`user_id`) qua API | EP + BVA | EP-FR04-33, EP-FR04-38, EP-FR04-39, EP-FR04-40, BVA-FR04-21, BVA-FR04-22 | Đã đăng nhập `test@eshop.com` (`id = 2`). Tài khoản Admin có `id = 1` (`admin@eshop.com`). | 1. Trên UI, mở DevTools xóa thuộc tính `disabled` của ô Email, sửa thành `"hacker@evil.com"` và bấm Cập nhật.<br>2. Gửi `PUT /api/users/me` với body: `{"id": 1, "user_id": 1, "name": "Hacked", "email": "hacker@evil.com", "password": "Hacked123!", "login_attempts": 99, "phone": "0912345678", "shipping_address": "HCM"}`.<br>3. Kiểm tra `GET /api/users/me` của `test@eshop.com` và thử đăng nhập bằng mật khẩu cũ `Test1234!`, đồng thời kiểm tra hồ sơ Admin (`id = 1`). | 1. Email của `test@eshop.com` vẫn là `"test@eshop.com"`, mật khẩu cũ `Test1234!` vẫn đăng nhập được, `login_attempts` không đổi.<br>2. Hồ sơ của Admin (`id = 1`) hoàn toàn không bị thay đổi. | [Pending Execution] | [Pending] |
| TC-FR04-018 | Kiểm tra chống Stored XSS trên Họ Tên, Số điện thoại và Địa chỉ giao hàng (SEC-04) | EP | EP-FR04-09, EP-FR04-24, EP-FR04-30 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Nhập `Họ Tên` = `"<img src=x onerror=alert('XSS_NAME')>"`.<br>2. Nhập `Địa chỉ giao hàng` = `"<script>alert('XSS_ADDR')</script>"`.<br>3. Gửi cập nhật (qua UI hoặc API nếu SĐT chặn) kèm thử `phone = "<script>alert(1)</script>"` qua API.<br>4. Tải lại trang `/profile` và trang chủ `/`, quan sát thanh Navbar (`"Chào, ..."`). | 1. Payload XSS trong `phone` bị từ chối định dạng.<br>2. `Họ Tên` và `Địa chỉ` nếu được lưu phải được escape hoàn toàn khi hiển thị trên form và trên Navbar; **không** có hộp thoại `alert('XSS_NAME')` hay `alert('XSS_ADDR')` nào được thực thi. | [Pending Execution] | [Pending] |
| TC-FR04-019 | Kiểm tra chống SQL Injection trên các trường cập nhật hồ sơ (SEC-05) | EP | EP-FR04-10, EP-FR04-31 | Đã đăng nhập `test@eshop.com`, đang ở trang `/profile`. | 1. Gửi cập nhật với `name` = `"Robert'); DROP TABLE users;--"` và `shipping_address` = `"'; UPDATE users SET role='admin' WHERE email='test@eshop.com';--"`.<br>2. Tải lại trang và kiểm tra bảng `users` cùng quyền của `test@eshop.com`. | Câu lệnh SQL được tham số hóa an toàn; chuỗi được lưu nguyên văn như văn bản thuần; bảng `users` vẫn tồn tại và `role` không bị thay đổi. | [Pending Execution] | [Pending] |
| TC-FR04-020 | Kiểm tra không rò rỉ dữ liệu nhạy cảm (`password`, `reset_token`) trong response `GET /api/users/me` | EP | EP-FR04-55 | Đã đăng nhập `test@eshop.com`. | 1. Mở DevTools -> tab Network.<br>2. Tải lại trang `/profile` và chọn request `GET /api/users/me`.<br>3. Kiểm tra toàn bộ các trường JSON trong phần Response. | Response chỉ trả về các thông tin hồ sơ cần thiết (`id`, `name`, `email`, `role`, `phone`, `shipping_address`); **không** chứa trường `password` (hash) hay `reset_token`. | [Pending Execution] | [Pending] |

### 4.3 Ma trận Truy vết Độ phủ (Traceability Summary)

* **Tổng số Test Case**: `20` (`TC-FR04-001` đến `TC-FR04-020`).
* **Độ phủ Phân vùng tương đương (EP)**: Phủ đủ `56 / 56` phân vùng (`EP-FR04-01` đến `EP-FR04-56`) và `8 / 8` ràng buộc giao diện (`GUI-01` đến `GUI-08`).
* **Độ phủ Giá trị biên (BVA)**: Phủ đủ `23 / 23` điểm biên (`BVA-FR04-01` đến `BVA-FR04-23`).

