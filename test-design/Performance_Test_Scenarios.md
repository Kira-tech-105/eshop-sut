# Thiết Kế Kịch Bản Kiểm Thử Hiệu Năng (Performance Test Scenarios) — EShop SUT

> **Hệ thống kiểm thử (SUT):** EShop Backend API (`Node.js + Express + SQLite`, Base URL: `http://localhost:3000`)  
> **Phạm vi:** Thiết kế 3 kịch bản kiểm thử hiệu năng (**Load Test**, **Stress Test**, **Spike Test**) trên cùng một luồng nghiệp vụ End-to-End (E2E).

---

## 1. Đặc Tả Luồng Nghiệp Vụ E2E

Mỗi Virtual User (VU / Thread) sẽ thực hiện tuần tự 3 bước sau trong một vòng lặp (iteration):

| Bước | Chức năng (FR) | Nhóm Endpoint | API Endpoint | Dữ liệu truyền / Trích xuất (Correlation) |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Đăng nhập** (`FR-02`) | **Auth-heavy** | `POST /api/login` | **Input:** `email`, `password` (từ CSV Data Set)<br>**Extract:** `jwt_token` từ JSON response |
| **2** | **Xem lịch sử đơn hàng** (`FR-11`) | **Read-heavy** | `GET /api/orders/my-orders` | **Header:** `Authorization: Bearer <jwt_token>`<br>**Extract:** `order_id` của một đơn có `status = "pending"` |
| **3** | **Hủy đơn hàng đang chờ xử lý** (`FR-10`) | **Transactional** | `PUT /api/orders/:id/cancel` | **Header:** `Authorization: Bearer <jwt_token>`<br>**Path Param:** `:id = <order_id>` vừa trích xuất |

---

## 2. Cách Luồng Nghiệp Vụ Bao Phủ Cả 3 Nhóm Endpoint

Luồng E2E gồm 3 bước trên được thiết kế để phản ánh trọn vẹn một chu trình tương tác thực tế của người dùng, đồng thời tạo tải đồng đều lên cả 3 nhóm xử lý cốt lõi của hệ thống:

1. **Nhóm Auth-heavy (`FR-02` — `POST /api/login`):**
   - Kiểm tra năng lực xác thực tài khoản, kiểm tra trạng thái khóa (`locked_until`), cập nhật bộ đếm đăng nhập (`UPDATE users SET login_attempts = 0...`), và tác vụ tốn CPU là **ký JWT token (`jwt.sign`)**.
   - Ngoài ra, token sinh ra tại bước này còn buộc middleware `authenticateToken` phải thực hiện **xác minh chữ ký (`jwt.verify`)** ở cả bước 2 và bước 3.
2. **Nhóm Read-heavy (`FR-11` — `GET /api/orders/my-orders`):**
   - Kiểm tra năng lực đọc và truy vấn dữ liệu có điều kiện lọc + sắp xếp trên CSDL (`SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC`).
   - Đánh giá độ trễ (latency) và băng thông trả về payload JSON khi bảng `orders` có nhiều bản ghi và nhiều người dùng đồng thời đọc dữ liệu.
3. **Nhóm Transactional (`FR-10` — `PUT /api/orders/:id/cancel`):**
   - Kiểm tra nghiệp vụ ghi dữ liệu có trạng thái (stateful write) theo chuỗi **Đọc → Kiểm tra điều kiện State Machine → Ghi cập nhật** (`SELECT` đơn hàng theo `id` & `user_id` → kiểm tra trạng thái hợp lệ → `UPDATE orders SET status = 'canceled'`).
   - Đây là điểm dễ phát sinh nghẽn cổ chai nhất trên kiến trúc `Express + SQLite` do cơ chế khóa ghi toàn cục (file-level write lock) của SQLite và nguy cơ tranh chấp dữ liệu (race condition / `SQLITE_BUSY`) khi nhiều yêu cầu ghi diễn ra đồng thời.

---

## 3. Bảng Tổng Hợp Thông Số 3 Kịch Bản Kiểm Thử

| Thông số | Kịch bản 1: Load Test | Kịch bản 2: Stress Test | Kịch bản 3: Spike Test |
| :--- | :--- | :--- | :--- |
| **Mục tiêu chính** | Xác minh hệ thống vận hành ổn định dưới mức tải kỳ vọng hằng ngày (Baseline SLA) | Tăng tải vượt ngưỡng theo từng bậc để tìm điểm bão hòa, điểm gãy và khả năng phục hồi | Đánh giá sức chịu đựng và khả năng hồi phục khi tải tăng vọt đột ngột trong thời gian ngắn |
| **Số lượng VUs (Threads)** | **25 VUs** | **0 → 120 VUs** (tối đa **120 VUs**) | Tải nền **10 VUs** → Đột biến **120 VUs** → Hạ về **10 VUs** |
| **Ramp-up** | **30 giây** (~0.83 VU/giây) | **180 giây** (tăng đều ~0.67 VU/giây) | Tải nền: `10s`<br>**Spike lên:** `10s` (10 → 120 VUs)<br>**Spike xuống:** `10s` (120 → 10 VUs) |
| **Thời gian chạy (Duration)** | **2 phút 30 giây** (`150s`: 30s ramp-up + 120s steady-state) | **4 phút** (`240s`: 180s ramp-up + 60s giữ đỉnh 120 VUs) | **3 phút** (`180s`: 40s nền + 10s lên + 60s đỉnh + 10s xuống + 60s phục hồi) |
| **Think-time** | **2 – 4 giây** (Uniform Random) | **1 – 2 giây** (Uniform Random) | **0.5 – 1.5 giây** (Uniform Random) |
| **Kịch bản Lockout (FR-02)** | 100% tài khoản hợp lệ | **95% hợp lệ / 5% sai mật khẩu** (kích hoạt khóa 3 lần) | **95% hợp lệ / 5% sai mật khẩu** (kích hoạt khóa 3 lần) |
| **Listener (Report View)** | **Summary Report** | **Aggregate Report** | **View Results Tree** *(chỉ bật `Errors`)* |
---

## 4. Thiết Kế Chi Tiết 3 Kịch Bản Kiểm Thử

### Kịch bản 1: Load Test (Kiểm Thử Tải Mục Tiêu)

#### 4.1.1. Mục tiêu
Đánh giá hiệu năng, độ ổn định và mức tiêu thụ tài nguyên (CPU, RAM tiến trình `node`, thời gian khóa SQLite) của hệ thống EShop trong điều kiện lưu lượng truy cập bình thường đến cao điểm hằng ngày. Thiết lập bộ chỉ số chuẩn (Baseline) để so sánh với Stress Test và Spike Test.

#### 4.1.2. Thông số đề xuất
- **Số lượng Virtual Users (Threads):** `25 VUs`
- **Ramp-up:** `30 giây` (tăng tuyến tính khoảng 0.83 VU/giây để tránh sốc tải khởi động)
- **Thời gian giữ tải ổn định (Steady State):** `120 giây` (2 phút)
- **Tổng thời gian chạy (Duration):** `150 giây` (**2 phút 30 giây**)
- **Think-time (giữa các bước):** `2,000 – 4,000 ms` (Uniform Random Timer)
  - Sau Bước 1 (`POST /api/login`): nghỉ `2 – 3 giây` (mô phỏng người dùng chuyển sang trang Lịch sử đơn hàng).
  - Sau Bước 2 (`GET /api/orders/my-orders`): nghỉ `2 – 4 giây` mô phỏng người dùng xem danh sách và bấm nút Hủy đơn).
  - Sau Bước 3 (`PUT /api/orders/:id/cancel`): nghỉ `2 – 3 giây` trước khi bắt đầu vòng lặp mới.
- **Dữ liệu tài khoản:** `100%` tài khoản hợp lệ (không kích hoạt khóa tài khoản).
- **Listener (Report View):** `Summary Report`.

#### 4.1.3. Biểu đồ tải (Load Profile)
```text
VUs
 25 |      ____________________________________
    |     /                                    |
 12 |    /                                     |
    |   /                                      |
  0 +--+---------------------------------------+----> Thời gian
    0s 30s (Ramp-up)        150s (Steady: 2p)

```

#### 4.1.4. Tiêu chí đánh giá (Pass/Fail Criteria)
- **Tỷ lệ lỗi (Error Rate):** `< 1%` (chỉ tính lỗi hệ thống 5xx / timeout / `SQLITE_BUSY`).
- **Thời gian phản hồi (Response Time — p95):**
  - `POST /api/login`: `≤ 500 ms`
  - `GET /api/orders/my-orders`: `≤ 400 ms`
  - `PUT /api/orders/:id/cancel`: `≤ 600 ms`
- **Thông lượng (Throughput):** Ổn định trong suốt 2 phút steady-state, không suy giảm dần theo thời gian.

---

### Kịch bản 2: Stress Test (Kiểm Thử Sức Chịu Đựng & Tìm Điểm Gãy)

#### 4.2.1. Mục tiêu
Tăng dần số lượng người dùng đồng thời vượt quá ngưỡng thiết kế của kiến trúc `Node.js + SQLite` nhằm:
1. Xác định **điểm bão hòa (Saturation Point)** — thời điểm Response Time bắt đầu tăng vọt trong khi Throughput đi ngang.
2. Xác định **điểm gãy (Breaking Point)** — mức VUs khiến tỷ lệ lỗi vượt ngưỡng (ví dụ: lỗi `SQLITE_BUSY`, timeout, hoặc Express event loop bị nghẽn).
3. Kiểm chứng hoạt động của cơ chế khóa tài khoản sau 3 lần đăng nhập sai (`FR-02`) trong điều kiện tải cao.

#### 4.2.2. Thông số đề xuất
- **Số lượng Virtual Users (Threads):** Tăng tuyến tính từ `0` lên tối đa `120 VUs`.
- **Ramp-up:** `180 giây` (3 phút — tăng đều khoảng `0.67 VU/giây`, tương đương `+20 VUs` mỗi `30 giây` để dễ quan sát điểm gãy trên biểu đồ HTML report).
- **Thời gian giữ đỉnh (`120 VUs`):** `60 giây` (1 phút).
- **Tổng thời gian chạy (Duration):** `240 giây` (**4 phút**).
- **Think-time (giữa các bước):** `1,000 – 2,000 ms` (rút ngắn hơn Load Test để gia tăng mật độ request/giây và áp lực ghi đồng thời vào bảng `users` & `orders`).
- **Xử lý Lockout (`FR-02`):** Sử dụng file CSV chứa `95%` tài khoản hợp lệ và `5%` tài khoản cố tình sai mật khẩu để kích hoạt cơ chế khóa sau 3 lần thử.
- **Listener (Report View):** `Aggregate Report`.

#### 4.2.3. Biểu đồ tải (Load Profile)
```text
VUs
120 |                                  ____________
 90 |                          _______/            |
 60 |                  _______/                    |
 30 |          _______/                            |
  0 +---------+------------------------------------+--> Thời gian
    0s       180s (Linear Ramp-up: 3p)           240s (Hold: 1p)

```

#### 4.2.4. Các dấu hiệu cần quan sát (Bottleneck Indicators)
- Mức VUs tại đó `p95 response time` vượt quá `2,000 ms` hoặc `Error Rate (5xx) > 5%`.
- Tần suất xuất hiện lỗi `500 Internal Server Error` (đặc biệt là `SQLITE_BUSY: database is locked` tại `POST /api/login` và `PUT /api/orders/:id/cancel` do cả hai đều thực hiện câu lệnh `UPDATE`).
- Ghi nhận mã phản hồi `401` / `423` từ nhóm `5%` tài khoản sai mật khẩu (tách riêng, không gộp vào tỷ lệ lỗi sập hệ thống `5xx`).
- Sau khi kết thúc bài test, thực hiện khôi phục `database.sqlite.bak` để reset trạng thái khóa tài khoản và đơn hàng `pending` trước khi chạy kịch bản tiếp theo.

---

### Kịch bản 3: Spike Test (Kiểm Thử Đột Biến Tải)

#### 4.3.1. Mục tiêu
Mô phỏng tình huống thực tế khi lưu lượng tăng vọt bất ngờ (ví dụ: sau một đợt Flash Sale hoặc sự cố thông báo đơn hàng khiến hàng trăm người dùng cùng lúc đăng nhập, kiểm tra lịch sử và hủy đơn hàng chờ xử lý). Đánh giá xem hệ thống có bị sập (crash), treo kết nối hay tự phục hồi nhanh chóng sau khi cơn bão truy cập đi qua.

#### 4.3.2. Thông số đề xuất
- **Số lượng Virtual Users (Threads):**
- Tải nền (Baseline): `10 VUs`
- Đỉnh đột biến (Spike Peak): `120 VUs` (tăng đột ngột **12 lần** so với tải nền)
- **Ramp-up & Giai đoạn thực thi:**
1. **Khởi động tải nền (Baseline):** `0 → 10 VUs` trong `10 giây`, giữ `10 VUs` trong `30 giây` (`0s – 40s`).
2. **Đột biến tăng (Spike Up):** `10 → 120 VUs` trong `10 giây` (`+11 VUs/giây`, từ `40s – 50s`).
3. **Giữ đỉnh đột biến (Spike Hold):** Duy trì `120 VUs` trong `60 giây` (`50s – 110s`).
4. **Hạ tải đột ngột (Spike Drop):** `120 → 10 VUs` trong `10 giây` (`110s – 120s`, cấu hình qua cột `Shutdown Time`).
5. **Giai đoạn phục hồi (Recovery):** Duy trì `10 VUs` trong `60 giây` (`120s – 180s`) để đo thời gian hồi phục (Recovery Time) về mức độ trễ bình thường.

* **Tổng thời gian chạy:** `180 giây` (**3 phút**).
* **Think-time (giữa các bước):** `500 – 1,500 ms` (Uniform Random Timer — mô phỏng hành vi người dùng thao tác nhanh, liên tục trong tình huống khẩn cấp).
* **Xử lý Lockout (`FR-02`):** Tương tự Stress Test (`95%` hợp lệ / `5%` sai mật khẩu).
* **Listener (Report View):** `View Results Tree` *(chỉ tích chọn `Log/Display Only: Errors` để tránh tràn RAM JMeter khi đạt đỉnh `120 VUs`)*.

#### 4.3.3. Biểu đồ tải (Load Profile)
```text
VUs
120 |           ____________
    |          |   Spike    |
    |          |   (60s)    |
 10 |   _______|            |____________
    |  / Base   10s      10s   Recovery  |
  0 +--+-------+------------+------------+--> Thời gian
    0s 10s    40s          110s         180s

```

#### 4.3.4. Tiêu chí đánh giá (Pass/Fail Criteria)
- **Không sập dịch vụ:** Backend Node.js không bị crash (unhandled exception / out of memory) trong suốt pha Spike.
* **Phục hồi tự động (Recovery):** Trong vòng `≤ 30 giây` kể từ khi hạ tải về `10 VUs` (sau giây thứ 120), `Error Rate (5xx)` phải trở về `< 1%` và `p95 Response Time` trở lại tương đương giai đoạn tải nền (`≤ 500 ms`).

## 5. Lưu Ý Quan Trọng Về Dữ Liệu Kiểm Thử (Test Data Strategy)

Do Bước 3 (`PUT /api/orders/:id/cancel`) là thao tác **thay đổi trạng thái không lũy đẳng (non-idempotent)** — một đơn hàng sau khi hủy sẽ chuyển sang `canceled` và mọi yêu cầu hủy lại đơn đó sẽ trả về `HTTP 400 ("Cannot cancel this order.")` — cần áp dụng chiến lược dữ liệu sau khi triển khai trên JMeter hoặc k6:

1. **Chuẩn bị sẵn dữ liệu mồi (Pre-seeded Pending Orders):**
   - Tạo sẵn tập tài khoản test (ví dụ: `300` user) và nạp sẵn đủ số lượng đơn hàng `status = 'pending'` cho mỗi user trong SQLite (ước tính mỗi VU trong Load/Stress/Spike Test có thể hủy `30 – 150` đơn hàng) để tránh tình trạng hết đơn `pending` gây ra lỗi nghiệp vụ `400` giả tạo.
2. **Tách biệt tài khoản theo VU:**
   - Mỗi VU sử dụng một tài khoản riêng biệt (đọc từ file CSV với chế độ `Sharing mode: All threads` không lặp trùng) để tránh tình trạng 2 VU cùng đọc và cùng gửi lệnh hủy một `order_id` giống nhau (trừ trường hợp cố ý kiểm thử Race Condition).
3. **Reset CSDL giữa các kịch bản:**
   - Khôi phục bản sao lưu sạch của `backend/database.sqlite` trước khi chạy từng kịch bản (Load → Stress → Spike) để đảm bảo điều kiện môi trường và kích thước bảng nhất quán.

---

## 6. Cấu Trúc File CSV Data-Driven Cho JMeter (`jmeter_perf_data_120.csv`)

File dữ liệu mẫu gồm **120 dòng dữ liệu** (`perf_user_001` → `perf_user_120`) được lưu tại [jmeter_perf_data_120.csv], dùng chung cho cả 3 kịch bản **Load**, **Stress** và **Spike**.

### 6.1. Đặc tả các cột trong file CSV

| STT | Tên cột (Variable Name) | Kiểu dữ liệu | Ví dụ | Vai trò trong luồng E2E / JMeter |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `user_id` | Integer | `3` | ID tài khoản trong bảng `users` (bắt đầu từ `3` vì ID `1`, `2` là tài khoản mặc định `admin` và `test`). Dùng khi seed DB và đối chiếu response. |
| 2 | `full_name` | String | `Nguyen Van An` | Họ tên người dùng, phục vụ tạo dữ liệu mồi qua `POST /api/register` hoặc SQLite seed. |
| 3 | `email` | String | `perf_user_001@eshop.com` | Tham số đầu vào cho Bước 1 (`POST /api/login`). |
| 4 | `password` | String | `PerfUser001!` | Mật khẩu đạt chuẩn mạnh `FR-01` cho Bước 1 (`POST /api/login`). |
| 5 | `order_id` | Integer | `1` | Mã đơn hàng `pending` tương ứng của user, dùng cho Bước 3 (`PUT /api/orders/${order_id}/cancel`) hoặc làm giá trị đối chiếu. |
| 6 | `initial_status` | String | `pending` | Trạng thái khởi tạo của đơn hàng trong bảng `orders` (đảm bảo hợp lệ để hủy theo `FR-10`). |
| 7 | `total_amount` | Integer | `300000` | Tổng tiền đơn hàng (VNĐ), dùng khi seed bảng `orders` hoặc gọi `POST /api/checkout` tạo đơn bổ sung. |
| 8 | `shipping_address` | String (Quoted) | `"123 Le Loi, Q1, TP.HCM"` | Địa chỉ giao hàng (bọc ngoặc kép chuẩn RFC 4180), dùng khi seed bảng `orders` hoặc `POST /api/checkout`. |
| 9 | `expected_cancel_code` | Integer | `200` | Mã HTTP kỳ vọng cho **Response Assertion** tại Bước 3 (`PUT /api/orders/:id/cancel`). |

### 6.2. Cấu hình `CSV Data Set Config` khuyến nghị trong JMeter

| Thuộc tính JMeter | Giá trị đề xuất | Giải thích |
| :--- | :--- | :--- |
| **Filename** | `jmeter_perf_data_120.csv` | Đường dẫn tới file CSV chứa 120 bản ghi. |
| **File encoding** | `UTF-8` | Đảm bảo hiển thị đúng ký tự tiếng Việt nếu có. |
| **Ignore first line** | `True` | Bỏ qua dòng header đầu tiên khi đọc dữ liệu. |
| **Delimiter** | `,` | Ký tự phân tách cột chuẩn CSV. |
| **Allow quoted data?** | `True` | **Bắt buộc bật** vì cột `shipping_address` chứa dấu phẩy được bọc trong dấu nháy kép `"..."`. |
| **Recycle on EOF?** | `True` | Cho phép quay vòng lại từ dòng 1 khi số lượt chạy/VUs vượt quá 120 (cần thiết cho Load chạy nhiều vòng, Stress 300 VUs và Spike 250 VUs). |
| **Stop thread on EOF?** | `False` | Không dừng sớm Thread Group khi đọc hết 120 dòng. |
| **Sharing mode** | `All threads` | Phân bổ tuần tự từng dòng cho các VU đồng thời để giảm xung đột cùng tài khoản. |

> **Lưu ý khi dùng 120 dòng cho Stress (`300 VUs`) và Spike (`250 VUs`):** Do `PUT /api/orders/:id/cancel` chỉ hủy được 1 lần trên mỗi đơn `pending`, khi JMeter quay vòng (`Recycle on EOF = True`) lặp lại cùng một `email`, nên kết hợp **JSON Extractor** (`$..[?(@.status=='pending')].id`) ở Bước 2 (với mỗi user được seed nhiều đơn `pending`) hoặc bổ sung bước pre-condition `POST /api/checkout` dùng `${total_amount}` và `${shipping_address}` từ CSV để luôn có đơn `pending` mới cho Bước 3.
