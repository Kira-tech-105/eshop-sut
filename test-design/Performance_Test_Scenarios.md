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
| **Số lượng VUs (Threads)** | **50 VUs** | **50 → 100 → 150 → 200 → 250 → 300 VUs** (tối đa **300 VUs**) | Tải nền **20 VUs** → Đột biến **250 VUs** → Hạ về **20 VUs** |
| **Ramp-up** | **60 giây** (~0.83 VU/giây) | **Stepping:** +50 VUs mỗi **60 giây** (giữ 2 phút/bậc) | Tải nền: 30s<br>**Spike lên:** **10 giây** (20 → 250 VUs)<br>**Spike xuống:** **10 giây** (250 → 20 VUs) |
| **Thời gian chạy (Duration)** | **6 phút 30 giây** (1 phút ramp-up + **5 phút steady-state** + 30s ramp-down) | **15 phút** (5 bậc tăng tải + giữ đỉnh 300 VUs trong 2 phút + 1 phút ramp-down) | **6 phút** (1.5 phút tải nền + **2 phút giữ đỉnh Spike** + 2 phút phục hồi) |
| **Think-time** | **2 – 5 giây** (Uniform Random) | **1 – 2 giây** (Uniform Random) | **0.5 – 1.5 giây** (Uniform Random) |

---

## 4. Thiết Kế Chi Tiết 3 Kịch Bản Kiểm Thử

### Kịch bản 1: Load Test (Kiểm Thử Tải Mục Tiêu)

#### 4.1.1. Mục tiêu
Đánh giá hiệu năng, độ ổn định và mức tiêu thụ tài nguyên (CPU, RAM, thời gian khóa SQLite) của hệ thống EShop trong điều kiện lưu lượng truy cập bình thường đến cao điểm hằng ngày. Thiết lập bộ chỉ số chuẩn (Baseline) để so sánh với Stress Test và Spike Test.

#### 4.1.2. Thông số đề xuất
- **Số lượng Virtual Users (Threads):** `50 VUs`
- **Ramp-up:** `60 giây` (tăng tuyến tính khoảng 1 VU mỗi 1.2 giây để tránh sốc tải khởi động)
- **Thời gian giữ tải ổn định (Steady State):** `300 giây` (5 phút)
- **Ramp-down:** `30 giây`
- **Tổng thời gian chạy:** `390 giây` (**6 phút 30 giây**)
- **Think-time (giữa các bước):** `2,000 – 5,000 ms` (Uniform Random Timer)
  - Sau Bước 1 (`POST /api/login`): nghỉ `2 – 3 giây` (mô phỏng người dùng chuyển sang trang Lịch sử đơn hàng).
  - Sau Bước 2 (`GET /api/orders/my-orders`): nghỉ `3 – 5 giây` (mô phỏng người dùng xem danh sách và bấm nút Hủy đơn).
  - Sau Bước 3 (`PUT /api/orders/:id/cancel`): nghỉ `2 – 3 giây` trước khi bắt đầu vòng lặp mới.

#### 4.1.3. Biểu đồ tải (Load Profile)
```text
VUs
 50 |        ____________________________________
    |       /                                    \
 25 |      /                                      \
    |     /                                        \
  0 +----+------------------------------------------+----> Thời gian
    0s  60s (Ramp-up)        360s (Steady: 5p)    390s
```

#### 4.1.4. Tiêu chí đánh giá (Pass/Fail Criteria)
- **Tỷ lệ lỗi (Error Rate):** `< 1%` (chỉ tính lỗi hệ thống 5xx / timeout / `SQLITE_BUSY`).
- **Thời gian phản hồi (Response Time — p95):**
  - `POST /api/login`: `≤ 500 ms`
  - `GET /api/orders/my-orders`: `≤ 400 ms`
  - `PUT /api/orders/:id/cancel`: `≤ 600 ms`
- **Thông lượng (Throughput):** Ổn định trong suốt 5 phút steady-state, không suy giảm dần theo thời gian.

---

### Kịch bản 2: Stress Test (Kiểm Thử Sức Chịu Đựng & Tìm Điểm Gãy)

#### 4.2.1. Mục tiêu
Tăng dần số lượng người dùng đồng thời vượt quá ngưỡng thiết kế của kiến trúc `Node.js + SQLite` nhằm:
1. Xác định **điểm bão hòa (Saturation Point)** — thời điểm Response Time bắt đầu tăng vọt trong khi Throughput đi ngang.
2. Xác định **điểm gãy (Breaking Point)** — mức VUs khiến tỷ lệ lỗi vượt ngưỡng (ví dụ: lỗi `SQLITE_BUSY`, timeout, hoặc Express event loop bị nghẽn).
3. Kiểm tra khả năng tự phục hồi của hệ thống sau khi hạ tải.

#### 4.2.2. Thông số đề xuất
- **Số lượng Virtual Users (Threads):** Tăng theo từng bậc từ `50` lên tối đa `300 VUs` (`50 → 100 → 150 → 200 → 250 → 300 VUs`).
- **Ramp-up (Stepping Thread Group):**
  - Mỗi bậc tăng thêm `+50 VUs` trong `30 giây`, sau đó giữ tải bậc đó `90 giây` để hệ thống ổn định và ghi nhận chỉ số (tổng `2 phút / bậc`).
  - Tại bậc đỉnh `300 VUs`: giữ tải trong `120 giây` (2 phút).
  - Ramp-down: giảm từ `300 → 0 VUs` trong `60 giây`.
- **Tổng thời gian chạy:** `~15 phút` (`900 giây`).
- **Think-time (giữa các bước):** `1,000 – 2,000 ms` (rút ngắn hơn Load Test để gia tăng mật độ request/giây và áp lực ghi đồng thời vào bảng `users` & `orders`).

#### 4.2.3. Biểu đồ tải (Load Profile)
```text
VUs
300 |                                          ________
250 |                                   ______/        \
200 |                            ______/                \
150 |                     ______/                        \
100 |              ______/                                \
 50 |       ______/                                        \
  0 +------+------+------+------+------+------+--------+----+--> Thời gian
    0p     2p     4p     6p     8p    10p    12p      14p  15p
```

#### 4.2.4. Các dấu hiệu cần quan sát (Bottleneck Indicators)
- Mức VUs tại đó `p95 response time` vượt quá `2,000 ms` hoặc `Error Rate > 5%`.
- Tần suất xuất hiện lỗi `500 Internal Server Error` (đặc biệt là `SQLITE_BUSY: database is locked` tại `POST /api/login` và `PUT /api/orders/:id/cancel` do cả hai đều thực hiện câu lệnh `UPDATE`).
- Kiểm tra sau phút 15: hệ thống có trở lại phản hồi bình thường với `10 VUs` thử nghiệm mà không cần khởi động lại server hay không.

---

### Kịch bản 3: Spike Test (Kiểm Thử Đột Biến Tải)

#### 4.3.1. Mục tiêu
Mô phỏng tình huống thực tế khi lưu lượng tăng vọt bất ngờ (ví dụ: sau một đợt Flash Sale hoặc sự cố thông báo đơn hàng khiến hàng trăm người dùng cùng lúc đăng nhập, kiểm tra lịch sử và hủy đơn hàng chờ xử lý). Đánh giá xem hệ thống có bị sập (crash), treo kết nối hay tự phục hồi nhanh chóng sau khi cơn bão truy cập đi qua.

#### 4.3.2. Thông số đề xuất
- **Số lượng Virtual Users (Threads):**
  - Tải nền (Baseline): `20 VUs`
  - Đỉnh đột biến (Spike Peak): `250 VUs` (tăng đột ngột **12.5 lần** so với tải nền)
- **Ramp-up & Giai đoạn thực thi:**
  1. **Khởi động tải nền:** `0 → 20 VUs` trong `30 giây`, giữ `20 VUs` trong `60 giây`.
  2. **Đột biến tăng (Spike Up):** `20 → 250 VUs` trong `10 giây` (~23 VUs/giây).
  3. **Giữ đỉnh đột biến (Spike Hold):** Duy trì `250 VUs` trong `120 giây` (2 phút).
  4. **Hạ tải đột ngột (Spike Drop):** `250 → 20 VUs` trong `10 giây`.
  5. **Giai đoạn phục hồi (Recovery):** Duy trì `20 VUs` trong `120 giây` (2 phút) để đo thời gian hồi phục (Recovery Time) về mức độ trễ bình thường.
- **Tổng thời gian chạy:** `350 giây` (**~6 phút**).
- **Think-time (giữa các bước):** `500 – 1,500 ms` (mô phỏng hành vi người dùng thao tác nhanh, liên tục trong tình huống khẩn cấp / sự kiện nóng).

#### 4.3.3. Biểu đồ tải (Load Profile)
```text
VUs
250 |             ____________
    |            |            |
    |            |   Spike    |
    |            |   (2p)     |
 20 |   _________|            |____________
    |  / Baseline  10s    10s   Recovery   \
  0 +--+---------+------------+------------+--> Thời gian
    0s 30s      90s          220s         350s
```

#### 4.3.4. Tiêu chí đánh giá (Pass/Fail Criteria)
- **Không sập dịch vụ:** Backend Node.js không bị crash (unhandled exception / out of memory) trong suốt pha Spike.
- **Phục hồi tự động (Recovery):** Trong vòng `≤ 30 giây` kể từ khi hạ tải về `20 VUs` (sau giây thứ 230), `Error Rate` phải trở về `< 1%` và `p95 Response Time` trở lại tương đương giai đoạn tải nền (`≤ 500 ms`).

---

## 5. Lưu Ý Quan Trọng Về Dữ Liệu Kiểm Thử (Test Data Strategy)

Do Bước 3 (`PUT /api/orders/:id/cancel`) là thao tác **thay đổi trạng thái không lũy đẳng (non-idempotent)** — một đơn hàng sau khi hủy sẽ chuyển sang `canceled` và mọi yêu cầu hủy lại đơn đó sẽ trả về `HTTP 400 ("Cannot cancel this order.")` — cần áp dụng chiến lược dữ liệu sau khi triển khai trên JMeter hoặc k6:

1. **Chuẩn bị sẵn dữ liệu mồi (Pre-seeded Pending Orders):**
   - Tạo sẵn tập tài khoản test (ví dụ: `300` user) và nạp sẵn đủ số lượng đơn hàng `status = 'pending'` cho mỗi user trong SQLite (ước tính mỗi VU trong Load/Stress/Spike Test có thể hủy `30 – 150` đơn hàng) để tránh tình trạng hết đơn `pending` gây ra lỗi nghiệp vụ `400` giả tạo.
2. **Tách biệt tài khoản theo VU:**
   - Mỗi VU sử dụng một tài khoản riêng biệt (đọc từ file CSV với chế độ `Sharing mode: All threads` không lặp trùng) để tránh tình trạng 2 VU cùng đọc và cùng gửi lệnh hủy một `order_id` giống nhau (trừ trường hợp cố ý kiểm thử Race Condition).
3. **Reset CSDL giữa các kịch bản:**
   - Khôi phục bản sao lưu sạch của `backend/database.sqlite` trước khi chạy từng kịch bản (Load → Stress → Spike) để đảm bảo điều kiện môi trường và kích thước bảng nhất quán.
