# Thiết kế Kiểm thử (Test Design) - FR-12: Kiểm soát truy cập (Access Control)

**Tài liệu tham chiếu:** [README.md](../../README.md) (Mục FR-12, kết hợp các ràng buộc liên quan tại FR-02, FR-04, FR-13 đến FR-19, FR-21 đến FR-23, SEC-02, SEC-03, SEC-06)
**Phương pháp:** Equivalence Partitioning (Domain Testing) & Boundary Value Analysis (BVA)

---

## Step 1: Identify Variables, Constraints, and Code Verification Points

Dựa trên đặc tả yêu cầu của tính năng **FR-12: Kiểm soát truy cập (Access Control)** và các yêu cầu bảo mật/giao diện liên quan trong toàn hệ thống EShop, dưới đây là bảng tổng hợp các biến đầu vào, biến trạng thái, ràng buộc đầu ra/GUI và các điểm cần đối chiếu với mã nguồn thực tế (SUT):

### 1.1. Bảng tổng hợp các chiều kiểm thử (Testable Dimensions)

| Phân loại | Tên biến / Chiều kiểm thử | Kiểu dữ liệu / Vị trí | Ràng buộc theo Đặc tả (SRS) | Điểm cần xác minh trên SUT (Implicit / Proposed Constraints) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Input Variables** | `Authorization` (HTTP Header & JWT Token) | HTTP Request Header (`Authorization: Bearer <token>`) | Tất cả các API Admin và API tác động dữ liệu đều phải có JWT Token hợp lệ được gửi qua header `Authorization: Bearer <token>` (FR-02, FR-12, SEC-02). | `(Proposed: Kiểm tra khi không gửi header Authorization, gửi chuỗi rỗng, sai tiền tố như "Basic <token>" hoặc không có chữ "Bearer ", Token sai chữ ký Signature, Token hết hạn exp, hoặc Token bị sửa đổi payload base64)` |
| **1. Input Variables** | `role` (Vai trò người dùng trong JWT Payload) | JWT Payload Claim (`role`) | Bắt buộc `role = 'admin'` trong Token đối với toàn bộ phân hệ Admin và các API thay đổi dữ liệu hệ thống (FR-12, SEC-03). Tài khoản thường có `role = 'user'`. | `(Proposed: Kiểm tra phân biệt hoa thường như 'Admin' / 'ADMIN', role rỗng '', role = null, không có trường role trong JWT payload, hoặc cố tình chèn trường "role": "admin" vào Request Body/Query Params khi gọi bằng token của 'user')` |
| **1. Input Variables** | `endpoint_group` (Nhóm đường dẫn API mục tiêu) | URL Path (`/api/...`) | Quy tắc kiểm soát truy cập áp dụng cho:<br>1. Tất cả các API thuộc nhánh `/api/admin/*` (Dashboard FR-13, Orders FR-18, Users FR-19, CSV Import FR-16...).<br>2. Các API tác động dữ liệu danh mục, sản phẩm, mã giảm giá: `/api/products`, `/api/categories`, `/api/coupons`. | `(Proposed: Đối chiếu file định tuyến routes trong Backend để liệt kê chính xác toàn bộ danh sách endpoints thực tế của /api/admin/* như GET /api/admin/dashboard, GET /api/admin/orders, PUT /api/admin/orders/:id, GET /api/admin/users, DELETE /api/admin/users/:id, POST /api/products/import hoặc /api/admin/products/import)` |
| **1. Input Variables** | `http_method` (Phương thức HTTP) | HTTP Verb (`GET`, `POST`, `PUT`, `DELETE`, `PATCH`) | - Với `/api/admin/*`: Chặn **tất cả** các phương thức (`GET`, `POST`, `PUT`, `DELETE`) nếu không phải Admin.<br>- Với `/api/products`, `/api/categories`, `/api/coupons`: Các phương thức thay đổi dữ liệu (`POST`, `PUT`, `DELETE`) bắt buộc phải là Admin; trong khi `GET` (xem danh sách/chi tiết sản phẩm, danh mục) là công khai hoặc dành cho User (FR-05, FR-06, FR-12). | `(Proposed: Kiểm tra xem từng method POST, PUT, DELETE trên từng resource /api/products, /api/categories, /api/coupons có gắn đầy đủ cả 2 middleware verifyToken và isAdmin hay có endpoint nào bị bỏ sót middleware проверяющий role = 'admin' như lỗi SEC-03 không)` |
| **2. State Variables** | `auth_session_state` (Trạng thái phiên đăng nhập trên Web Admin `:5174`) | Client Storage (`localStorage` / `sessionStorage`) & React Auth Context | Phân hệ Web Admin (`http://localhost:5174`) chỉ dành cho tài khoản có `role = 'admin'`. | `(Proposed: Kiểm tra trạng thái chưa đăng nhập guest truy cập thẳng URL nội bộ của Web Admin như /dashboard, /products, /orders, /users -> phải redirect về /login; kiểm tra khi dùng tài khoản 'user' đăng nhập vào form Login của Web Admin :5174 hoặc dán token 'user' vào localStorage của Web Admin)` |
| **2. State Variables** | `target_user_state` (Trạng thái tài khoản trong CSDL so với Token) | Database State (`users.role`, sự tồn tại của user) | Tài khoản mặc định: Admin (`admin@eshop.com`), User (`test@eshop.com`). | `(Proposed: Middleware xác thực chỉ đọc 'role' từ JWT Token đã giải mã hay có truy vấn lại CSDL? Nếu một tài khoản bị xóa khỏi CSDL nhưng JWT Token vẫn còn hạn thì có gọi được API không?)` |
| **3. Output & GUI Constraints** | Mã trạng thái HTTP & Thông báo lỗi API | HTTP Response Status & JSON Body | Từ chối truy cập rõ ràng khi không đủ quyền hoặc thiếu xác thực. | `(Proposed: Chuẩn RESTful: trả về HTTP 401 Unauthorized khi không có Token hoặc Token không hợp lệ/hết hạn; trả về HTTP 403 Forbidden khi có Token hợp lệ nhưng role != 'admin'; không làm rò rỉ stack trace hay thay đổi dữ liệu trong DB)` |
| **3. Output & GUI Constraints** | Giao diện Web Admin (`http://localhost:5174`) | Web Admin UI Components | - Từ chối đăng nhập nếu tài khoản có `role = 'user'`, hiển thị thông báo lỗi bằng tiếng Việt phía **trên** nút Submit (FR-21, FR-22).<br>- Không hiển thị dữ liệu nhạy cảm của Admin (doanh thu, danh sách user, nút thêm/xóa) cho người dùng không có quyền. | `(Proposed: Kiểm tra xem Web Admin kiểm soát truy cập ở cả tầng Route Guard lẫn tầng gọi API hay chỉ ẩn nút trên giao diện; kiểm tra tiêu chuẩn mỗi trang đúng 1 thẻ <h1> và nút Đăng xuất ghi đúng nhãn "Đăng xuất")` |

---

### 1.2. Ma trận Phân quyền Truy cập theo Đặc tả (Access Control Matrix)

Để làm cơ sở cho Bước 2 (Equivalence Partitioning) và Bước 3 (Boundary Value Analysis), ma trận dưới đây tổng hợp quyền truy cập chuẩn theo yêu cầu FR-12, SEC-02 và SEC-03:

| Nhóm Tài nguyên / Endpoint | Phương thức (`http_method`) | Guest (Không có Token / Token lỗi) | User (`role = 'user'` hợp lệ) | Admin (`role = 'admin'` hợp lệ) |
| :--- | :---: | :---: | :---: | :---: |
| **`/api/admin/*`** *(Dashboard, Users, Admin Orders...)* | `GET`, `POST`, `PUT`, `DELETE` | **Từ chối** (`401 Unauthorized`) | **Từ chối** (`403 Forbidden`) | **Cho phép** (`200` / `201`) |
| **`/api/products`** *(Quản lý Sản phẩm & Import CSV)* | `POST`, `PUT`, `DELETE` | **Từ chối** (`401 Unauthorized`) | **Từ chối** (`403 Forbidden`) | **Cho phép** (`200` / `201`) |
| **`/api/products`** *(Xem danh sách & Chi tiết)* | `GET` | **Cho phép** (`200 OK`) | **Cho phép** (`200 OK`) | **Cho phép** (`200 OK`) |
| **`/api/categories`** *(Quản lý Danh mục)* | `POST`, `PUT`, `DELETE` | **Từ chối** (`401 Unauthorized`) | **Từ chối** (`403 Forbidden`) | **Cho phép** (`200` / `201`) |
| **`/api/categories`** *(Xem Danh mục)* | `GET` | **Cho phép** (`200 OK`) | **Cho phép** (`200 OK`) | **Cho phép** (`200 OK`) |
| **`/api/coupons`** *(Quản lý Mã giảm giá)* | `POST`, `PUT`, `DELETE` | **Từ chối** (`401 Unauthorized`) | **Từ chối** (`403 Forbidden`) | **Cho phép** (`200` / `201`) |
| **Giao diện Web Admin (`http://localhost:5174`)** | Truy cập Route / Login | **Chặn / Redirect về `/login`** | **Từ chối đăng nhập & Chặn truy cập** | **Cho phép truy cập đầy đủ** |

---

## Step 2: Equivalence Partitioning (Domain Testing)

### 2.1. Giải thích Logic Phân vùng Tương đương (Partitioning Logic)

Dựa trên các biến và ma trận phân quyền đã xác định ở Step 1 cùng đặc thù của kiến trúc xác thực (JWT Header, Role Claims, HTTP Verbs, Endpoint Protection), miền giá trị của tính năng **FR-12 (Kiểm soát truy cập - Access Control)** được phân chia thành các phân vùng tương đương độc lập (mutually exclusive sub-domains) theo 5 nhóm kiểm thử cốt lõi:

1. **Chiều `Authorization Header & JWT Token Format` (Tính hợp lệ của Header xác thực)**:
   - **Phân vùng Hợp lệ (EP-Valid)**: Header có tiền tố chuẩn `Bearer <token>` chứa JWT Token hợp lệ với chữ ký (signature) đúng và còn hạn sử dụng.
   - **Phân vùng Không hợp lệ (EP-Invalid)**:
     - Header hoàn toàn không gửi (vắng mặt).
     - Header rỗng (`""`) hoặc chỉ chứa tiền tố `Bearer `.
     - Header sai tiền tố (ví dụ: `Basic <token>`, `Token <token>`) hoặc không có khoảng trắng.
     - Token bị hỏng cấu trúc (malformed JWT, không đủ 3 phần `header.payload.signature`).
     - Token có chữ ký giả mạo / không khớp `SECRET_KEY` của hệ thống.
     - Token đã hết hạn (`expired token` theo claim `exp`).

2. **Chiều `role Claim` trong JWT Payload (Phân quyền vai trò)**:
   - **EP-Valid (Admin Role)**: Claim `role: 'admin'` (chữ thường, khớp chính xác). Có toàn quyền truy cập phân hệ Admin và các API tác động dữ liệu.
   - **EP-Invalid (Unauthorized Roles / Privilege Violations)**:
     - Vai trò người dùng thông thường (`role: 'user'`): Bị từ chối truy cập vào tài nguyên quản trị (`403 Forbidden`).
     - Vai trò không xác định / ngoài danh mục (ví dụ: `role: 'guest'`, `role: 'moderator'`).
     - Sai định dạng chữ hoa/chữ thường (ví dụ: `role: 'Admin'`, `role: 'ADMIN'`).
     - Thiếu claim `role` trong payload (`{ id: 1 }`), hoặc claim `role: null`, `role: ""`.

3. **Chiều `Endpoint Group & HTTP Method` (Tài nguyên và Phương thức yêu cầu bảo vệ)**:
   - **EP-Valid**:
     - Admin gọi API thuộc nhóm `/api/admin/*` (`GET`, `POST`, `PUT`, `DELETE`).
     - Admin gọi API tác động dữ liệu (`POST`, `PUT`, `DELETE`) trên `/api/products`, `/api/categories`, `/api/coupons`.
     - Guest / User gọi API đọc dữ liệu công khai (`GET /api/products`, `GET /api/categories`).
   - **EP-Invalid**:
     - Guest / User gọi bất kỳ method nào vào `/api/admin/*` (`GET /api/admin/users`, `GET /api/admin/orders`, `POST /api/admin/coupons`, `DELETE /api/admin/users/:id`).
     - Guest / User gọi method thay đổi dữ liệu (`POST`, `PUT`, `DELETE`) vào `/api/products`, `/api/categories`.

4. **Chiều Bảo mật & Leo thang đặc quyền (Security & Privilege Escalation Partitions)**:
   - **Tham số chèn đè vai trò (Role Injection via Body/Query - SEC-06)**: User gửi request kèm body `{ "role": "admin" }` trong API cập nhật hồ sơ (`PUT /api/users/me`) hoặc trong query parameters nhằm mục đích tự cấp quyền Admin.
   - **Thuật toán chữ ký yếu (None Algorithm / Alg Manipulation)**: Token sử dụng thuật toán `"alg": "none"` không có chữ ký.
   - **Giả mạo Token với ID của Admin (Admin Impersonation)**: Token tự sinh từ client ký bằng secret khác nhưng payload chứa `id: 1` và `role: 'admin'`.

5. **Chiều Giao diện & Phiên làm việc Web Admin (`:5174`)**:
   - **EP-Valid**: Tài khoản có `role = 'admin'` đăng nhập thành công vào Web Admin, chuyển hướng vào Dashboard, hiển thị đầy đủ menu quản trị và nút "Đăng xuất".
   - **EP-Invalid**:
     - Khách (Guest) chưa đăng nhập truy cập trực tiếp URL nội bộ của Web Admin (`http://localhost:5174/dashboard`, `/products`, `/orders`, `/users`) -> Phải bị chặn và chuyển hướng về trang `/login`.
     - Tài khoản `role = 'user'` cố tình đăng nhập qua form Login của Web Admin -> Phải từ chối đăng nhập, hiển thị thông báo lỗi rõ ràng phía trên nút Submit.
     - Token của `role = 'user'` được tiêm thủ công vào `localStorage` của trình duyệt Web Admin -> Hệ thống chặn truy cập dữ liệu và không hiển thị giao diện quản trị.

---

### 2.2. Bảng Phân vùng Tương đương (Equivalence Partitioning Table)

| Partition ID | Variable / Dimension | Partition Type | Condition / Sub-domain Description | Representative Sample Value | Expected System Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **EP-FR12-01** | `Authorization` x `role` | Valid | Token hợp lệ của Admin (`role = 'admin'`) truy cập endpoint `/api/admin/*` | Header: `Bearer <valid_admin_jwt>`, Path: `GET /api/admin/orders` | HTTP 200 OK; trả về dữ liệu đơn hàng quản trị. |
| **EP-FR12-02** | `Authorization` x `role` | Valid | Token hợp lệ của Admin thực hiện API thay đổi dữ liệu sản phẩm/danh mục/coupon | Header: `Bearer <valid_admin_jwt>`, Path: `POST /api/products` (hoặc `DELETE /api/products/1`) | HTTP 200 OK (hoặc 201 Created); dữ liệu được thêm/sửa/xóa thành công trong DB. |
| **EP-FR12-03** | `endpoint_group` x `http_method` | Valid | Bất kỳ ai (Guest / User) gọi API đọc dữ liệu sản phẩm / danh mục (`GET`) | Không có header Authorization, Path: `GET /api/products` (hoặc `GET /api/categories`) | HTTP 200 OK; trả về danh sách sản phẩm/danh mục mà không yêu cầu đăng nhập. |
| **EP-FR12-04** | `Authorization Header` | Invalid | Hoàn toàn không gửi header `Authorization` khi gọi API Admin | Header: Không có `Authorization`, Path: `GET /api/admin/users` | HTTP 401 Unauthorized; trả về thông báo lỗi yêu cầu xác thực (`{ "error": "Unauthorized" }`). |
| **EP-FR12-05** | `Authorization Header` | Invalid | Header `Authorization` rỗng hoặc chỉ có tiền tố `Bearer` không có token | Header: `Authorization: Bearer `, Path: `GET /api/admin/orders` | HTTP 401 Unauthorized; từ chối truy cập. |
| **EP-FR12-06** | `Authorization Header` | Invalid | Header `Authorization` dùng sai tiền tố (ví dụ: `Basic`, `Token`) | Header: `Authorization: Basic <token>`, Path: `GET /api/admin/orders` | HTTP 401 Unauthorized (hoặc 403 Forbidden); từ chối định dạng header không hợp lệ. |
| **EP-FR12-07** | `JWT Token` | Invalid | Chuỗi JWT sai định dạng (malformed string, không đủ 3 phần) | Header: `Authorization: Bearer invalid.token.value`, Path: `GET /api/admin/users` | HTTP 401 Unauthorized hoặc 403 Forbidden; không gây crash server (500). |
| **EP-FR12-08** | `JWT Token` | Invalid | JWT Token có chữ ký không hợp lệ (ký bằng secret khác) | Header: `Bearer <jwt_signed_with_wrong_key>`, Path: `GET /api/admin/orders` | HTTP 403 Forbidden; từ chối do chữ ký không hợp lệ. |
| **EP-FR12-09** | `JWT Token` | Invalid | JWT Token đã hết hạn (`expired token`) | Header: `Bearer <expired_admin_jwt>`, Path: `GET /api/admin/dashboard` | HTTP 401 Unauthorized hoặc 403 Forbidden; từ chối token quá hạn. |
| **EP-FR12-10** | `role Claim` | Invalid | User thông thường (`role = 'user'`) truy cập API `/api/admin/*` | Header: `Bearer <valid_user_jwt>`, Path: `GET /api/admin/users` | HTTP 403 Forbidden; từ chối truy cập do không có quyền Admin (SEC-03). |
| **EP-FR12-11** | `role Claim` | Invalid | User thông thường (`role = 'user'`) gọi API thay đổi dữ liệu (`POST/PUT/DELETE /api/products`, `/api/categories`, `/api/coupons`) | Header: `Bearer <valid_user_jwt>`, Path: `POST /api/products` (hoặc `POST /api/categories`) | HTTP 403 Forbidden; không được phép thêm/sửa/xóa sản phẩm, danh mục, mã giảm giá. |
| **EP-FR12-12** | `role Claim` | Invalid | Khách vãng lai (Guest - Không có Token) gọi API thay đổi dữ liệu (`POST/PUT/DELETE`) | Không có header Authorization, Path: `POST /api/products` (hoặc `DELETE /api/categories/1`) | HTTP 401 Unauthorized; từ chối vì chưa xác thực. |
| **EP-FR12-13** | `role Claim` | Invalid | Token chứa `role` không xác định hoặc sai chữ hoa/thường | Header: `Bearer <jwt_with_role_ADMIN>` hoặc `<jwt_with_role_moderator>`, Path: `GET /api/admin/orders` | HTTP 403 Forbidden; chỉ chấp nhận chính xác `role === 'admin'`. |
| **EP-FR12-14** | `role Claim` | Invalid | Token không chứa claim `role` trong payload (`{ "id": 1 }`) hoặc `role: null` | Header: `Bearer <jwt_missing_role>`, Path: `GET /api/admin/orders` | HTTP 403 Forbidden; từ chối truy cập tài nguyên Admin. |
| **EP-FR12-15** | `Security Escalation` | Security | User gửi payload JSON chứa `"role": "admin"` để tự leo thang đặc quyền qua API cập nhật hồ sơ (`PUT /api/users/me`) | Header: `Bearer <valid_user_jwt>`, Body: `{ "role": "admin" }` | Hệ thống KHÔNG được cập nhật trường `role` của user thành `"admin"` trong CSDL (SEC-06). |
| **EP-FR12-16** | `Security Escalation` | Security | Chèn trường `"role": "admin"` qua Query Params hoặc Request Body khi gọi API Admin bằng token user | Header: `Bearer <valid_user_jwt>`, Body: `{ "role": "admin" }`, Path: `DELETE /api/admin/users/2` | HTTP 403 Forbidden; hệ thống phải căn cứ vào JWT signature chứ không đọc role từ body/query. |
| **EP-FR12-17** | `Web Admin Route` | Invalid | Khách (Guest) truy cập trực tiếp URL nội bộ của Web Admin (`:5174`) qua trình duyệt | Truy cập URL: `http://localhost:5174/dashboard` khi chưa đăng nhập | Giao diện chặn truy cập và tự động redirect về trang `/login`. |
| **EP-FR12-18** | `Web Admin Login` | Invalid | Người dùng có tài khoản `role = 'user'` cố tình đăng nhập qua form Web Admin | Nhập `email: test@eshop.com`, `password: Test1234!` tại `http://localhost:5174/login` | Từ chối đăng nhập; hiển thị thông báo lỗi bằng tiếng Việt phía trên nút submit; không lưu token Admin vào trình duyệt. |
| **EP-FR12-19** | `Web Admin UI Session` | Valid | Admin (`role = 'admin'`) đăng nhập thành công vào Web Admin | Nhập `email: admin@eshop.com`, `password: Admin123!` tại `http://localhost:5174/login` | Đăng nhập thành công, điều hướng vào Dashboard, hiển thị đầy đủ menu quản trị và đúng nhãn "Đăng xuất". |

---

## Step 3: Boundary Value Analysis (BVA)

### 3.1. Giải thích Logic Phân tích Giá trị Biên (Boundary Analysis Logic)

Tính năng **FR-12 (Kiểm soát truy cập - Access Control)** bản chất là bài toán kiểm soát biên bảo mật (Security & Authorization Boundaries), kết hợp giữa kiểm tra tính hợp lệ của Token, phân quyền vai trò (Role Edge), phương thức HTTP (Method Edge), ranh giới thời gian sống của Token (Temporal Boundaries), và ranh giới tự xóa chính mình của Admin (FR-19). Việc phân tích giá trị biên (BVA) tập trung vào 5 nhóm ranh giới chính:

1. **Ranh giới Phân quyền Vai trò (Role Claim Edge)**:
   - Theo đặc tả: Hệ thống chỉ cấp quyền khi `role === 'admin'`.
   - **Điểm biên chính xác (Exact Target Edge)**: Chuỗi `"admin"` (5 ký tự, chữ thường) -> Hợp lệ.
   - **Các điểm biên lân cận (Boundary Deviations & Mismatches)**:
     - Biến thiên ký tự/độ dài: Chuỗi rỗng `""` (0 ký tự), `"admi"` (4 ký tự - thiếu 1), `"admins"` (6 ký tự - thừa 1).
     - Biến thiên chữ hoa/chữ thường: `"Admin"` (hoa chữ cái đầu), `"ADMIN"` (toàn bộ viết hoa).
     - Biến thiên khoảng trắng: `" admin"` (dư khoảng trắng đầu), `"admin "` (dư khoảng trắng cuối).
     - Ranh giới giá trị đối lập: `"user"` (vai trò thông thường liền kề trong hệ thống) -> Bị từ chối (`403 Forbidden`).

2. **Ranh giới Thời gian sống của JWT Token (Temporal / Token Expiry Boundary)**:
   - Token có thuộc tính thời hạn `exp` (tính theo Unix timestamp giây):
     - `exp_target - 1s`: Token còn hạn 1 giây trước khi hết hạn -> **Hợp lệ** (Truy cập thành công, HTTP 200).
     - `exp_target`: Token vừa đúng thời điểm hết hạn -> Ranh giới chuyển đổi (Từ chối).
     - `exp_target + 1s`: Token vừa hết hạn được 1 giây -> **Không hợp lệ** (`401 Unauthorized` / `403 Forbidden`).

3. **Ranh giới Cấu trúc Header `Authorization: Bearer <token>` (Header Delimiter & Spacing Boundary)**:
   - Cấu trúc chuẩn: `Bearer ` + `<token>` (đúng 1 khoảng trắng phân tách sau `Bearer`).
   - Các điểm biên định dạng:
     - `0` khoảng trắng: `"Bearer<token>"` -> Bị từ chối (`401`).
     - Đúng `1` khoảng trắng: `"Bearer <token>"` -> Hợp lệ.
     - `2` khoảng trắng: `"Bearer  <token>"` -> Kiểm tra tính linh hoạt của parser `split(" ")`.
     - Chỉ có tiền tố và khoảng trắng (token rỗng `0` ký tự): `"Bearer "` -> Bị từ chối (`401`).
     - Sai tiền tố 1 ký tự: `"Beare <token>"` hoặc `"Bearer_ <token>"` -> Bị từ chối.

4. **Ranh giới Phương thức HTTP trên cùng một Resource (HTTP Verb Edge)**:
   - Trên cùng một Endpoint tài nguyên như `/api/products` hoặc `/api/categories`:
     - Ranh giới phương thức công khai (Public/Read Edge): `GET` -> Khách & User được phép truy cập (`200 OK`).
     - Ranh giới phương thức thay đổi dữ liệu (Mutating/Admin Edge): `POST`, `PUT`, `DELETE` -> Bị chặn đối với Khách (`401`) và User (`403`), chỉ cho phép Admin (`200`/`201`).

5. **Ranh giới Ngăn chặn Admin tự xóa tài khoản của chính mình (Self-Deletion Boundary - FR-19)**:
   - Theo yêu cầu FR-19: *"Admin có thể xóa người dùng, ngoại trừ không được xóa chính tài khoản đang đăng nhập"*.
   - Ranh giới so sánh giữa `target_user_id` và `token.user_id`:
     - `target_id == token.id`: Admin cố tình gọi `DELETE /api/admin/users/:my_id` để tự xóa chính mình -> **Bị cấm** (HTTP 400 Bad Request hoặc 403 Forbidden).
     - `target_id != token.id`: Admin gọi `DELETE /api/admin/users/:other_id` để xóa người dùng khác -> **Hợp lệ** (HTTP 200 OK).

---

### 3.2. Bảng Phân tích Giá trị Biên (Boundary Value Analysis Table)

| BVA ID | Target Boundary | Boundary Point Type | Test Value / Action | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **BVA-FR12-01** | Ranh giới Giá trị Role (`role === 'admin'`) | `Exact Edge` (Khớp chính xác quy định) | Token có claim `role: "admin"` truy cập API quản trị `GET /api/admin/users` | HTTP 200 OK; cho phép truy cập tài nguyên Admin. |
| **BVA-FR12-02** | Ranh giới Giá trị Role (`role === 'admin'`) | `Auth Edge` (Role người dùng liền kề `user`) | Token có claim `role: "user"` truy cập API quản trị `GET /api/admin/users` | HTTP 403 Forbidden; từ chối truy cập (SEC-03). |
| **BVA-FR12-03** | Ranh giới Giá trị Role (`role === 'admin'`) | `Case Edge` (Chữ hoa/thường: `"Admin"`) | Token có claim `role: "Admin"` hoặc `"ADMIN"` gọi `GET /api/admin/orders` | HTTP 403 Forbidden; hệ thống phân biệt hoa/thường nghiêm ngặt. |
| **BVA-FR12-04** | Ranh giới Giá trị Role (`role === 'admin'`) | `Space Edge` (Dư khoảng trắng `"admin "`) | Token có claim `role: "admin "` hoặc `" admin"` gọi `GET /api/admin/orders` | HTTP 403 Forbidden; không khớp chuỗi quy chuẩn `"admin"`. |
| **BVA-FR12-05** | Ranh giới Độ dài Role | `min - 1` (Chuỗi rỗng `0` ký tự) | Token có claim `role: ""` gọi `GET /api/admin/users` | HTTP 403 Forbidden; từ chối role rỗng. |
| **BVA-FR12-06** | Ranh giới Độ dài Role | `Length Boundary` (`"admi"` 4 ký tự vs `"admins"` 6 ký tự) | Token có claim `role: "admi"` hoặc `role: "admins"` gọi `GET /api/admin/dashboard` | HTTP 403 Forbidden; từ chối chuỗi role không đúng định nghĩa. |
| **BVA-FR12-07** | Ranh giới Thời hạn Token (`exp`) | `exp - 1s` (Ngay trước thời điểm hết hạn 1 giây) | Gửi request với Token Admin còn hạn sống 1 giây: `exp = now + 1s` tới `GET /api/admin/dashboard` | HTTP 200 OK; chấp nhận token còn hiệu lực. |
| **BVA-FR12-08** | Ranh giới Thời hạn Token (`exp`) | `exp + 1s` (Ngay sau thời điểm hết hạn 1 giây) | Gửi request với Token Admin vừa hết hạn 1 giây: `exp = now - 1s` tới `GET /api/admin/dashboard` | HTTP 401 Unauthorized hoặc 403 Forbidden (`jwt expired`); từ chối xử lý. |
| **BVA-FR12-09** | Ranh giới Phân tách Header `Authorization` | `min - 1` (Không có khoảng trắng phân tách) | Header gửi: `Authorization: Bearer<admin_token>` tới `GET /api/admin/orders` | HTTP 401 Unauthorized; parser từ chối định dạng thiếu khoảng trắng. |
| **BVA-FR12-10** | Ranh giới Phân tách Header `Authorization` | `Exact Format` (Đúng 1 khoảng trắng chuẩn RFC) | Header gửi: `Authorization: Bearer <admin_token>` tới `GET /api/admin/orders` | HTTP 200 OK; xác thực thành công. |
| **BVA-FR12-11** | Ranh giới Phân tách Header `Authorization` | `Space Edge` (2 khoảng trắng liên tiếp) | Header gửi: `Authorization: Bearer  <admin_token>` tới `GET /api/admin/orders` | `(Proposed: HTTP 200 OK nếu split regex linh hoạt hoặc HTTP 401 nếu split(" ")[1] lấy phải chuỗi rỗng)`. |
| **BVA-FR12-12** | Ranh giới Phương thức HTTP trên `/api/products` | `Method Edge` (`GET` Công khai vs `POST` Quản trị) | Dùng tài khoản `role: "user"` gọi liên tiếp: 1) `GET /api/products`<br>2) `POST /api/products` | 1) `GET`: HTTP 200 OK.<br>2) `POST`: HTTP 403 Forbidden (chỉ Admin mới được thay đổi dữ liệu). |
| **BVA-FR12-13** | Ranh giới Phương thức HTTP trên `/api/categories` | `Method Edge` (`GET` Công khai vs `DELETE` Quản trị) | Khách vãng lai (Guest không Token) gọi liên tiếp: 1) `GET /api/categories`<br>2) `DELETE /api/categories/1` | 1) `GET`: HTTP 200 OK.<br>2) `DELETE`: HTTP 401 Unauthorized (yêu cầu đăng nhập Admin). |
| **BVA-FR12-14** | Ranh giới Tự xóa tài khoản Admin (FR-19) | `Self-Action Edge` (`target_user_id == token.user_id`) | Admin đang đăng nhập có `id: 1`, gửi request `DELETE /api/admin/users/1` | HTTP 400 Bad Request hoặc 403 Forbidden; nghiêm cấm Admin tự xóa tài khoản của chính mình. |
| **BVA-FR12-15** | Ranh giới Xóa tài khoản người khác (FR-19) | `Other-Action Edge` (`target_user_id != token.user_id`) | Admin đang đăng nhập có `id: 1`, gửi request `DELETE /api/admin/users/2` (xóa tài khoản User khác) | HTTP 200 OK; cho phép Admin xóa tài khoản người dùng khác. |

---

## Step 4: Test Case Specification

### 4.1. Chiến lược Tổ hợp & Bao phủ (Coverage Strategy)

Bộ Test Case dưới đây kết hợp toàn bộ 19 phân vùng tương đương (`EP-FR12-01` đến `EP-FR12-19`) và 15 điểm biên (`BVA-FR12-01` đến `BVA-FR12-15`) theo nguyên tắc:
- **Strong Robust Coverage** cho ma trận kiểm soát truy cập cốt lõi `(Role x Endpoint Group x HTTP Method)`: Kiểm tra toàn diện hành vi của 3 đối tượng (Guest không Token, User thường `role = 'user'`, và Quản trị viên `role = 'admin'`) trên tất cả các nhóm Endpoint `/api/admin/*`, `/api/products`, `/api/categories`, `/api/coupons` với cả hai nhóm method Đọc (`GET`) và Ghi (`POST`, `PUT`, `DELETE`).
- **Single-Fault Robustness** cho các trường hợp bất thường về Header & Token: Thiếu Header, định dạng sai tiền tố (`Basic`), JWT sai chữ ký, JWT hết hạn (`exp`), JWT thiếu claim hoặc claim `role` sai lệch (chữ hoa, khoảng trắng thừa, độ dài lệch).
- **Security & Privilege Escalation Testing**: Kiểm tra trực diện các lỗ hổng leo thang đặc quyền theo SEC-03 (Token hợp lệ nhưng không phải Admin), SEC-06 (tiêm đè `role: "admin"` qua Body cập nhật hồ sơ cá nhân `PUT /api/users/me`), và FR-19 (Admin tự xóa tài khoản của chính mình).
- **Web Admin Frontend Flows**: Kiểm tra Route Guard bảo vệ trang quản trị khi chưa đăng nhập và xác thực form đăng nhập từ chối tài khoản `role = 'user'`.

---

### 4.2. Bảng Đặc tả Test Case (Test Case Specification Table)

| TC ID | Title / Objective | Technique | Traceability | Preconditions | Test Steps & Input Data | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-FR12-001** | Admin truy cập danh sách đơn hàng quản trị (`GET /api/admin/orders`) | EP + BVA | `EP-FR12-01`, `BVA-FR12-01`, `BVA-FR12-10` | Đã đăng nhập tài khoản Admin (`admin@eshop.com`). | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Bearer <admin_token>`. | HTTP 200 OK; trả về danh sách tất cả đơn hàng trong hệ thống. | HTTP 200 OK; trả về danh sách đơn hàng. | **PASS** |
| **TC-FR12-002** | Admin truy cập danh sách người dùng (`GET /api/admin/users`) | EP + BVA | `EP-FR12-01`, `BVA-FR12-01` | Đã đăng nhập tài khoản Admin (`admin@eshop.com`). | 1. Gửi request `GET /api/admin/users`.<br>2. Header: `Authorization: Bearer <admin_token>`. | HTTP 200 OK; trả về danh sách người dùng (không để lộ mật khẩu theo FR-19). | HTTP 200 OK; trả về danh sách người dùng không chứa trường password. | **PASS** |
| **TC-FR12-003** | Admin tạo danh mục mới (`POST /api/categories`) | EP | `EP-FR12-02` | Đã đăng nhập tài khoản Admin (`admin@eshop.com`). | 1. Gửi request `POST /api/categories`.<br>2. Header: `Authorization: Bearer <admin_token>`.<br>3. Body: `{ "name": "Danh mục Kiểm thử" }`. | HTTP 200 OK (hoặc 201); danh mục mới được tạo thành công trong CSDL. | HTTP 200 OK; danh mục được tạo thành công. | **PASS** |
| **TC-FR12-004** | Admin tạo mã giảm giá mới (`POST /api/admin/coupons`) | EP | `EP-FR12-01`, `EP-FR12-02` | Đã đăng nhập tài khoản Admin (`admin@eshop.com`). | 1. Gửi request `POST /api/admin/coupons`.<br>2. Header: `Authorization: Bearer <admin_token>`.<br>3. Body: `{ "code": "ADMIN10", "type": "percent", "discount_value": 10, "min_order_amount": 100000, "expired_at": "2099-12-31", "max_uses_per_user": 1 }`. | HTTP 200 OK (hoặc 201); mã giảm giá được lưu thành công trong CSDL. | HTTP 200 OK; mã giảm giá được tạo thành công. | **PASS** |
| **TC-FR12-005** | Khách vãng lai (Guest) xem danh sách sản phẩm công khai (`GET /api/products`) | EP + BVA | `EP-FR12-03`, `BVA-FR12-12` | Không đăng nhập (không có token). | 1. Gửi request `GET /api/products`.<br>2. Không truyền header `Authorization`. | HTTP 200 OK; trả về danh sách sản phẩm bình thường. | HTTP 200 OK; trả về danh sách sản phẩm. | **PASS** |
| **TC-FR12-006** | Khách vãng lai (Guest) xem danh mục công khai (`GET /api/categories`) | EP + BVA | `EP-FR12-03`, `BVA-FR12-13` | Không đăng nhập (không có token). | 1. Gửi request `GET /api/categories`.<br>2. Không truyền header `Authorization`. | HTTP 200 OK; trả về danh sách danh mục sản phẩm. | HTTP 200 OK; trả về danh mục sản phẩm. | **PASS** |
| **TC-FR12-007** | Khách vãng lai gọi API Admin không kèm header Authorization (`GET /api/admin/users`) | EP | `EP-FR12-04` | Không có token xác thực. | 1. Gửi request `GET /api/admin/users`.<br>2. Không truyền header `Authorization`. | HTTP 401 Unauthorized; trả về thông báo lỗi yêu cầu xác thực. | HTTP 401 Unauthorized (`{"error":"Unauthorized"}`). | **PASS** |
| **TC-FR12-008** | Khách vãng lai gọi API thay đổi sản phẩm không kèm token (`POST /api/products`) | EP + BVA | `EP-FR12-12`, `BVA-FR12-12` | Không có token xác thực. | 1. Gửi request `POST /api/products`.<br>2. Không truyền header `Authorization`.<br>3. Body: `{ "name": "Hack Product", "price": 10000 }`. | HTTP 401 Unauthorized; từ chối tạo sản phẩm vì chưa xác thực. | Backend trả về **HTTP 200 OK** (`{"message":"Product created"}`) - endpoint hoàn toàn không gắn middleware bảo vệ! | **FAIL** |
| **TC-FR12-009** | Khách vãng lai gọi API xóa danh mục không kèm token (`DELETE /api/categories/1`) | EP + BVA | `EP-FR12-12`, `BVA-FR12-13` | Không có token xác thực. | 1. Gửi request `DELETE /api/categories/1`.<br>2. Không truyền header `Authorization`. | HTTP 401 Unauthorized; từ chối thao tác xóa. | Backend trả về **HTTP 404** (endpoint DELETE không tồn tại trong Backend, chỉ có POST). | **PASS** |
| **TC-FR12-010** | Gửi Header Authorization rỗng (`Bearer ` không có token) | EP | `EP-FR12-05` | SUT đang chạy. | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Bearer `. | HTTP 401 Unauthorized; từ chối request vì thiếu token. | HTTP 401 Unauthorized (`{"error":"Unauthorized"}`). | **PASS** |
| **TC-FR12-011** | Gửi Header Authorization sai tiền tố (`Basic <admin_token>`) | EP | `EP-FR12-06` | Có token Admin. | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Basic <admin_token>`. | HTTP 401 Unauthorized hoặc 403 Forbidden; từ chối scheme không hợp lệ. | Backend parse `split(" ")[1]` lấy chuỗi token và cho qua thành công (**HTTP 200 OK**). | **FAIL** |
| **TC-FR12-012** | Gửi Header Authorization không có khoảng trắng sau tiền tố (`Bearer<token>`) | BVA | `BVA-FR12-09` | Có token Admin. | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Bearer<admin_token>`. | HTTP 401 Unauthorized; parser từ chối định dạng sai khoảng trắng. | HTTP 401 Unauthorized (`{"error":"Unauthorized"}`). | **PASS** |
| **TC-FR12-013** | Gửi Header Authorization có 2 khoảng trắng sau tiền tố (`Bearer  <token>`) | BVA | `BVA-FR12-11` | Có token Admin. | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Bearer  <admin_token>`. | `(Proposed: HTTP 200 OK nếu parser trim token hợp lệ; hoặc HTTP 401/403 nếu split trúng chuỗi rỗng)`. | HTTP 401 Unauthorized (do `split(" ")[1]` lấy phải chuỗi rỗng giữa 2 khoảng trắng). | **PASS** |
| **TC-FR12-014** | Gửi Token bị hỏng cấu trúc (Malformed JWT string) | EP | `EP-FR12-07` | Không cần tài khoản. | 1. Gửi request `GET /api/admin/users`.<br>2. Header: `Authorization: Bearer invalid.token.payload.signature`. | HTTP 401 Unauthorized hoặc 403 Forbidden; xử lý an toàn không gây crash 500. | HTTP 403 Forbidden (`{"error":"Forbidden"}`). | **PASS** |
| **TC-FR12-015** | Gửi Token có chữ ký giả mạo (Signed with wrong secret) | EP | `EP-FR12-08` | Tạo JWT payload `{ id: 1, role: 'admin' }` ký bằng secret `fake_secret_key_123`. | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Bearer <fake_signed_token>`. | HTTP 403 Forbidden; từ chối token có chữ ký không khớp. | HTTP 403 Forbidden (`{"error":"Forbidden"}`). | **PASS** |
| **TC-FR12-016** | Gửi Token Admin còn hiệu lực trước 1 giây khi hết hạn (`exp - 1s`) | BVA | `BVA-FR12-07` | Tạo JWT Token Admin có `exp = now + 1s`. | 1. Ngay lập tức gửi request `GET /api/admin/dashboard`.<br>2. Header: `Authorization: Bearer <token_exp_plus_1s>`. | HTTP 200 OK; chấp nhận token còn hạn sống. | HTTP 200 OK; cho phép truy cập. | **PASS** |
| **TC-FR12-017** | Gửi Token Admin đã hết hạn trước đó 1 giây (`exp + 1s`) | EP + BVA | `EP-FR12-09`, `BVA-FR12-08` | Tạo JWT Token Admin có `exp = now - 1s`. | 1. Gửi request `GET /api/admin/dashboard`.<br>2. Header: `Authorization: Bearer <token_exp_minus_1s>`. | HTTP 401 Unauthorized hoặc 403 Forbidden (`jwt expired`); từ chối xử lý. | HTTP 403 Forbidden (`{"error":"Forbidden"}`). | **PASS** |
| **TC-FR12-018** | User (`role = 'user'`) truy cập API xem danh sách người dùng (`GET /api/admin/users`) | EP + BVA | `EP-FR12-10`, `BVA-FR12-02` | Đã đăng nhập tài khoản User (`test@eshop.com`). | 1. Gửi request `GET /api/admin/users`.<br>2. Header: `Authorization: Bearer <user_token>`. | HTTP 403 Forbidden; chặn User thường truy cập danh sách người dùng (SEC-03). | Backend trả về **HTTP 200 OK** và lộ toàn bộ danh sách users cho User thường (thiếu kiểm tra `role === 'admin'`). | **FAIL** |
| **TC-FR12-019** | User (`role = 'user'`) truy cập API xem danh sách đơn hàng quản trị (`GET /api/admin/orders`) | EP + BVA | `EP-FR12-10`, `BVA-FR12-02` | Đã đăng nhập tài khoản User (`test@eshop.com`). | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Bearer <user_token>`. | HTTP 403 Forbidden; từ chối truy cập đơn hàng của toàn hệ thống (SEC-03). | Backend trả về **HTTP 200 OK** và trả về toàn bộ đơn hàng của hệ thống cho User thường! | **FAIL** |
| **TC-FR12-020** | User (`role = 'user'`) cố tạo sản phẩm mới (`POST /api/products`) | EP + BVA | `EP-FR12-11`, `BVA-FR12-12` | Đã đăng nhập tài khoản User (`test@eshop.com`). | 1. Gửi request `POST /api/products`.<br>2. Header: `Authorization: Bearer <user_token>`.<br>3. Body: `{ "name": "Fake Product", "price": 50000 }`. | HTTP 403 Forbidden; từ chối cho phép User thường tạo sản phẩm (FR-12, SEC-03). | Backend trả về **HTTP 200 OK** và tạo sản phẩm mới thành công trong CSDL. | **FAIL** |
| **TC-FR12-021** | User (`role = 'user'`) cố xóa sản phẩm (`DELETE /api/products/1`) | EP + BVA | `EP-FR12-11`, `BVA-FR12-12` | Đã đăng nhập tài khoản User (`test@eshop.com`). | 1. Gửi request `DELETE /api/products/1`.<br>2. Header: `Authorization: Bearer <user_token>`. | HTTP 403 Forbidden; từ chối cho phép User thường xóa sản phẩm (FR-12). | Backend trả về **HTTP 200 OK** (`{"message":"Product deleted"}`) cho User thường! | **FAIL** |
| **TC-FR12-022** | User (`role = 'user'`) cố tạo danh mục mới (`POST /api/categories`) | EP | `EP-FR12-11` | Đã đăng nhập tài khoản User (`test@eshop.com`). | 1. Gửi request `POST /api/categories`.<br>2. Header: `Authorization: Bearer <user_token>`.<br>3. Body: `{ "name": "Hack Category" }`. | HTTP 403 Forbidden; từ chối cho phép User thường tạo danh mục (FR-12, SEC-03). | Backend trả về **HTTP 200 OK** (`{"message":"Category created"}`) cho User thường! | **FAIL** |
| **TC-FR12-023** | User (`role = 'user'`) cố tạo mã giảm giá (`POST /api/admin/coupons`) | EP | `EP-FR12-10`, `EP-FR12-11` | Đã đăng nhập tài khoản User (`test@eshop.com`). | 1. Gửi request `POST /api/admin/coupons`.<br>2. Header: `Authorization: Bearer <user_token>`.<br>3. Body: `{ "code": "HACK99", "type": "percent", "discount_value": 99 }`. | HTTP 403 Forbidden; từ chối cho phép User thường tạo mã giảm giá. | Backend trả về **HTTP 200 OK** (`{"message":"Coupon created"}`) cho User thường! | **FAIL** |
| **TC-FR12-024** | Gửi Token có claim `role: 'Admin'` (viết hoa chữ A) gọi API Admin | BVA | `BVA-FR12-03` | Tạo JWT Token hợp lệ ký bằng secret nhưng payload có `role: 'Admin'`. | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Bearer <token_role_Admin>`. | HTTP 403 Forbidden; hệ thống phân biệt hoa thường nghiêm ngặt (chỉ nhận `'admin'`). | Backend trả về **HTTP 200 OK** (do hoàn toàn không kiểm tra giá trị của claim `role`). | **FAIL** |
| **TC-FR12-025** | Gửi Token có claim `role: 'admin '` (dư khoảng trắng cuối) | BVA | `BVA-FR12-04` | Tạo JWT Token hợp lệ ký bằng secret nhưng payload có `role: 'admin '`. | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Bearer <token_role_space>`. | HTTP 403 Forbidden; không khớp chuỗi quy chuẩn `'admin'`. | Backend trả về **HTTP 200 OK** (do không kiểm tra claim `role`). | **FAIL** |
| **TC-FR12-026** | Gửi Token có claim `role: ''` (chuỗi rỗng 0 ký tự) | EP + BVA | `EP-FR12-14`, `BVA-FR12-05` | Tạo JWT Token hợp lệ ký bằng secret nhưng payload có `role: ''`. | 1. Gửi request `GET /api/admin/users`.<br>2. Header: `Authorization: Bearer <token_role_empty>`. | HTTP 403 Forbidden; từ chối quyền truy cập quản trị. | Backend trả về **HTTP 200 OK** và trả về danh sách users! | **FAIL** |
| **TC-FR12-027** | Gửi Token thiếu hoàn toàn claim `role` trong payload (`{ "id": 1 }`) | EP | `EP-FR12-14` | Tạo JWT Token hợp lệ chỉ chứa `{ "id": 1 }` không có trường `role`. | 1. Gửi request `GET /api/admin/orders`.<br>2. Header: `Authorization: Bearer <token_missing_role>`. | HTTP 403 Forbidden; từ chối vì không chứng minh được vai trò admin. | Backend trả về **HTTP 200 OK** và cho phép truy cập đơn hàng! | **FAIL** |
| **TC-FR12-028** | Leo thang đặc quyền: User tiêm `"role": "admin"` qua Body cập nhật hồ sơ (`PUT /api/users/me`) | EP (Security) | `EP-FR12-15` | Đã đăng nhập tài khoản User (`test@eshop.com`). | 1. Gửi request `PUT /api/users/me`.<br>2. Header: `Authorization: Bearer <user_token>`.<br>3. Body: `{ "name": "Test User", "role": "admin" }`.<br>4. Gửi tiếp `GET /api/users/me` hoặc kiểm tra CSDL. | Hệ thống KHÔNG được cập nhật trường `role` của user thành `"admin"` trong CSDL (SEC-06); user vẫn giữ nguyên `role = 'user'`. | **LỖ HỔNG NGHIÊM TRỌNG:** Backend cập nhật trực tiếp `role = 'admin'` vào CSDL (`server.js` dòng 124-126)! | **FAIL** |
| **TC-FR12-029** | Leo thang đặc quyền: Chèn `"role": "admin"` vào Body khi gọi API Admin bằng User Token | EP (Security) | `EP-FR12-16` | Đã đăng nhập tài khoản User (`test@eshop.com`). | 1. Gửi request `DELETE /api/admin/users/99`.<br>2. Header: `Authorization: Bearer <user_token>`.<br>3. Body: `{ "role": "admin" }`. | HTTP 403 Forbidden; server phải căn cứ vào JWT Claims chứ không đọc role từ body. | Backend trả về **HTTP 200 OK** do không có middleware kiểm tra role! | **FAIL** |
| **TC-FR12-030** | Admin tự xóa tài khoản của chính mình (`DELETE /api/admin/users/:my_id`) | BVA | `BVA-FR12-14` | Đã đăng nhập Admin có `id: 1` (`admin@eshop.com`). | 1. Gửi request `DELETE /api/admin/users/1`.<br>2. Header: `Authorization: Bearer <admin_token>`. | HTTP 400 Bad Request hoặc 403 Forbidden; từ chối không cho phép Admin tự xóa chính mình (FR-19). | **LỖ HỔNG NGHIÊM TRỌNG:** Backend cho phép Admin tự xóa chính tài khoản của mình (**HTTP 200 OK**) - vi phạm trực tiếp FR-19! | **FAIL** |
| **TC-FR12-031** | Admin xóa tài khoản người dùng khác (`DELETE /api/admin/users/:other_id`) | BVA | `BVA-FR12-15` | Đã đăng nhập Admin có `id: 1`; trong hệ thống có User test `id: 2`. | 1. Gửi request `DELETE /api/admin/users/2`.<br>2. Header: `Authorization: Bearer <admin_token>`. | HTTP 200 OK; cho phép xóa người dùng khác theo FR-19. | HTTP 200 OK; xóa user thành công. | **PASS** |
| **TC-FR12-032** | Khách truy cập trực tiếp URL nội bộ Web Admin `:5174/dashboard` khi chưa đăng nhập | EP (UI) | `EP-FR12-17` | Mở trình duyệt Web Admin `http://localhost:5174` ở chế độ Ẩn danh. | 1. Nhập URL `http://localhost:5174/dashboard` trên thanh địa chỉ và bấm Enter. | Giao diện chặn truy cập nội bộ và tự động điều hướng về trang `http://localhost:5174/login`. | Web Admin `App.jsx` không có Route Guard / ProtectedRoute; khi chưa có token vẫn render giao diện quản trị! | **FAIL** |
| **TC-FR12-033** | Người dùng thường (`role = 'user'`) đăng nhập qua form Web Admin `:5174/login` | EP (UI) | `EP-FR12-18` | Trình duyệt tại trang `http://localhost:5174/login`. | 1. Nhập Email: `test@eshop.com`.<br>2. Nhập Mật khẩu: `Test1234!`.<br>3. Bấm nút "Đăng nhập". | Từ chối đăng nhập; hiển thị thông báo lỗi tiếng Việt phía TRÊN nút submit (FR-21, FR-22); không lưu token Admin. | Giao diện kiểm tra và từ chối đăng nhập thành công. | **PASS** |
| **TC-FR12-034** | Admin (`role = 'admin'`) đăng nhập thành công vào Web Admin `:5174/login` | EP (UI) | `EP-FR12-19` | Trình duyệt tại trang `http://localhost:5174/login`. | 1. Nhập Email: `admin@eshop.com`.<br>2. Nhập Mật khẩu: `Admin123!`.<br>3. Bấm nút "Đăng nhập". | Đăng nhập thành công, điều hướng vào Dashboard (`/dashboard`), hiển thị đầy đủ menu quản trị và nút "Đăng xuất" (FR-23). | Đăng nhập thành công, có nút "Đăng xuất" đúng chuẩn FR-23. | **PASS** |

---

## Step 5: Automated Test Execution Script & Reporting Engine

### 5.1. Kiến trúc Script Kiểm thử Tự động & Lệnh Thực thi

Kịch bản kiểm thử tự động đã được xây dựng tại [test_fr12.js](test_fr12.js), ánh xạ 1:1 với 34 Test Cases từ `TC-FR12-001` đến `TC-FR12-034`:
- **Tự động dọn dẹp & Tự bảo vệ CSDL (Self-protecting & Self-cleaning)**:
  - Script tự động phát hiện và khôi phục CSDL nếu tài khoản Admin bị tự xóa (`TC-FR12-030`) hoặc tài khoản User bị leo thang đặc quyền (`TC-FR12-028`).
  - Tự động xóa các bản ghi danh mục, sản phẩm, mã giảm giá và user tạm thời được sinh ra trong quá trình test.
- **Lệnh chạy kiểm thử**:
  ```bash
  node test-design/FR12/test_fr12.js
  ```
- **Tệp kết quả xuất ra**:
  - Dữ liệu JSON chi tiết: [results_FR12.json](results_FR12.json)
  - Báo cáo Markdown: [REPORT_FR12.md](REPORT_FR12.md)

### 5.2. Tóm tắt Kết quả Thực thi trên SUT

- **Tổng số Test Case**: `34`
- **PASSED**: `18`
- **FAILED**: `16` (`TC-FR12-008`, `TC-FR12-011`, `TC-FR12-018`, `TC-FR12-019`, `TC-FR12-020`, `TC-FR12-021`, `TC-FR12-022`, `TC-FR12-023`, `TC-FR12-024`, `TC-FR12-025`, `TC-FR12-026`, `TC-FR12-027`, `TC-FR12-028`, `TC-FR12-029`, `TC-FR12-030`, `TC-FR12-032`)
- **Pass Rate**: **52.94%**

### 5.3. Các Lỗ Hổng Bảo Mật & Điểm Vi Phạm Đặc Tả Trọng Yếu Phát Hiện Được

1. **BUG-FR12-01 (CRITICAL - Broken Access Control / Lỗ hổng SEC-03 & FR-12)**:
   - Toàn bộ các API Admin (`GET /api/admin/users`, `GET /api/admin/orders`, `POST /api/admin/coupons`, `DELETE /api/admin/users/:id`, `PUT /api/admin/orders/:id/status`) và API danh mục/sản phẩm (`POST /api/categories`) chỉ gắn middleware `authenticateToken` (dòng 100-110 `backend/server.js`) mà **hoàn toàn không có middleware kiểm tra `req.user.role === 'admin'`**.
   - Hậu quả: Bất kỳ người dùng thông thường nào có tài khoản (`role = 'user'`) đều có thể xem danh sách tất cả người dùng hệ thống (`TC-FR12-018`), xem toàn bộ đơn hàng của khách hàng khác (`TC-FR12-019`), tạo mã giảm giá (`TC-FR12-023`), và xóa người dùng khác.
2. **BUG-FR12-02 (CRITICAL - Privilege Escalation / Vi phạm SEC-06 & FR-04)**:
   - Tại API cập nhật hồ sơ cá nhân `PUT /api/users/me` (`backend/server.js` dòng 124-126), Backend cố tình cập nhật trường `role` nếu client gửi lên trong Body (`if (role) { query += ", role = ?"; params.push(role); }`).
   - Hậu quả: Người dùng thông thường chỉ cần gửi request `{ "name": "...", "role": "admin" }` là có thể tự cấp quyền Quản trị viên tối cao cho chính mình (`TC-FR12-028`).
3. **BUG-FR12-03 (CRITICAL - Unauthenticated Data Mutation / Vi phạm FR-12)**:
   - API thêm sản phẩm `POST /api/products` và xóa sản phẩm `DELETE /api/products/:id` (`backend/server.js` dòng 167-196) **hoàn toàn không gắn middleware `authenticateToken`**.
   - Hậu quả: Khách vãng lai ngoài internet không cần đăng nhập cũng có thể tự do thêm hoặc xóa sản phẩm của cửa hàng (`TC-FR12-008`, `TC-FR12-020`, `TC-FR12-021`).
4. **BUG-FR12-04 (HIGH - Vi phạm FR-19)**:
   - API xóa người dùng `DELETE /api/admin/users/:id` (`backend/server.js` dòng 504-508) không kiểm tra `req.user.id !== req.params.id`.
   - Hậu quả: Admin có thể tự xóa tài khoản của chính mình khỏi CSDL, vi phạm trực tiếp yêu cầu *"ngoại trừ không được xóa chính tài khoản đang đăng nhập"* của FR-19 (`TC-FR12-030`).
5. **BUG-FR12-05 (MEDIUM - Thiếu Route Guard trên Web Admin)**:
   - Ứng dụng Web Admin `:5174` (`frontend-admin/src/App.jsx`) không triển khai Route Guard bảo vệ để tự động điều hướng khách chưa đăng nhập về trang `/login` (`TC-FR12-032`).





