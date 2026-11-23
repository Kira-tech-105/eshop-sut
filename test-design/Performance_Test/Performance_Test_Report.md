# Báo Cáo Phân Tích Kết Quả Kiểm Thử Hiệu Năng (Performance Test Report) — EShop SUT

> **Hệ thống kiểm thử (SUT):** EShop Backend API (`Node.js + Express + SQLite`, Base URL: `http://localhost:3000`)  
> **Luồng nghiệp vụ E2E:** `POST /api/login` (`FR-02`) → `GET /api/orders/my-orders` (`FR-11`) → `PUT /api/orders/:id/cancel` (`FR-10`)  
> **Dữ liệu kiểm thử:** `120` tài khoản test × `40` đơn hàng `pending` = `4,800` đơn hàng mồi (nạp lại sạch qua `backend/seed_perf_data.js` trước mỗi kịch bản)  
> **Nguồn dữ liệu phân tích:** Các file log `.jtl` và HTML Dashboard trong `test-design/Performance_Test/results/`:
> - [load_result.jtl](file:///d:/23-24/Year%20IV/1st%20Semester/KCPM/Project-App/eshop-sut/test-design/Performance_Test/results/load_result.jtl) (`25 VUs`, `150s`, `100%` tài khoản hợp lệ)
> - [stress_result.jtl](file:///d:/23-24/Year%20IV/1st%20Semester/KCPM/Project-App/eshop-sut/test-design/Performance_Test/results/stress_result.jtl) (`0 → 120 VUs`, `240s`, `95%` hợp lệ / `5%` sai mật khẩu)
> - [spike_result.jtl](file:///d:/23-24/Year%20IV/1st%20Semester/KCPM/Project-App/eshop-sut/test-design/Performance_Test/results/spike_result.jtl) (`10 → 120 → 10 VUs`, `180s`, `95%` hợp lệ / `5%` sai mật khẩu)
> - [endurance_result.jtl](file:///d:/23-24/Year%20IV/1st%20Semester/KCPM/Project-App/eshop-sut/test-design/Performance_Test/results/endurance_result.jtl) (`20 VUs`, `720s / 12 phút`, `100%` tài khoản hợp lệ)

---

## 1. Tổng Hợp Các Chỉ Số Hiệu Năng Chính

### 1.1. Bảng So Sánh Tổng Quan 4 Kịch Bản (`Total`)

| Kịch bản | Cấu hình tải | Tổng Samples | Avg (ms) | Median (ms) | p95 (ms) | p99 (ms) | Max (ms) | Throughput (RPS) | Tổng Error Rate (%) | System Error Rate `5xx` (%) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Load Test** | `25 VUs` / `150s` | **1,285** | 4.56 | 4.0 | 10.0 | 11.0 | 25 | **8.59** | **0.00%** (`0`) | **0.00%** |
| **Stress Test** | `0 → 120 VUs` / `240s` | **12,097** | 3.03 | 3.0 | 7.0 | 9.0 | 26 | **50.43** *(đỉnh 80.01)* | **1.74%** (`211`)* | **0.00%** |
| **Spike Test** | `10 → 120 → 10 VUs` / `180s` | **8,930** | 3.53 | 3.0 | 8.0 | 10.0 | 28 | **49.69** *(đỉnh 119.03)* | **1.75%** (`156`)* | **0.00%** |
| **Endurance Test** | `20 VUs` / `720s` (12 phút) | **5,166** | 5.41 | 4.0 | 11.0 | 16.0 | 49 | **7.18** *(steady 7.46)* | **0.00%** (`0`) | **0.00%** |

> \* **Ghi chú:** Toàn bộ `211` lỗi ở **Stress Test** và `156` lỗi ở **Spike Test** đều là phản hồi `401 Unauthorized` / `403 Forbidden` có chủ đích từ nhóm **5% tài khoản cố tình sai mật khẩu** để kiểm thử cơ chế khóa tài khoản (`FR-02`). **Không phát sinh bất kỳ lỗi hệ thống (`5xx`), `SQLITE_BUSY`, `Timeout` hay lỗi nghiệp vụ `400` nào trên toàn bộ 27,478 requests đã thực thi.**

---

### 1.2. Chi Tiết Chỉ Số Theo Từng Kịch Bản & Từng API

*(Các chỉ số phân vị khớp 100% với JMeter HTML Dashboard `statistics.json` của từng kịch bản.)*

#### A. Load Test (`25 VUs`, Ramp-up `30s`, Duration `150s`)

| API Endpoint | Samples | Avg (ms) | Median (ms) | p95 (ms) | p99 (ms) | Max (ms) | Throughput (RPS) | Errors | Error Rate (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `01_FR-02_Login` (`POST /api/login`) | 436 | 3.43 | 3.0 | 5.0 | 8.26 | 25 | 2.93 | 0 | 0.00% |
| `02_FR-11_Get_My_Orders` (`GET /api/orders/my-orders`) | 431 | 2.76 | 3.0 | 5.0 | 7.68 | 9 | 2.94 | 0 | 0.00% |
| `03_FR-10_Cancel_Order` (`PUT /api/orders/:id/cancel`) | 418 | 7.59 | 8.0 | 11.0 | 13.00 | 16 | 2.91 | 0 | 0.00% |
| **Total** | **1,285** | **4.56** | **4.0** | **10.0** | **11.00** | **25** | **8.59** | **0** | **0.00%** |

#### B. Stress Test (`0 → 120 VUs`, Ramp-up `180s`, Hold `60s`, Duration `240s`)

| API Endpoint | Samples | Avg (ms) | Median (ms) | p95 (ms) | p99 (ms) | Max (ms) | Throughput (RPS) | Errors | Error Rate (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `01_FR-02_Login` (`POST /api/login`) | 4,214 | 2.37 | 2.0 | 4.0 | 6.00 | 26 | 17.57 | 211 | 5.01% *(401/403)* |
| `02_FR-11_Get_My_Orders` (`GET /api/orders/my-orders`) | 3,963 | 1.86 | 2.0 | 4.0 | 5.00 | 13 | 16.63 | 0 | 0.00% |
| `03_FR-10_Cancel_Order` (`PUT /api/orders/:id/cancel`) | 3,920 | 4.91 | 4.0 | 8.0 | 10.00 | 17 | 16.56 | 0 | 0.00% |
| **Total** | **12,097** | **3.03** | **3.0** | **7.0** | **9.00** | **26** | **50.43** | **211** | **1.74%** |

#### C. Spike Test (`10 → 120 → 10 VUs`, Duration `180s`)

| API Endpoint | Samples | Avg (ms) | Median (ms) | p95 (ms) | p99 (ms) | Max (ms) | Throughput (RPS) | Errors | Error Rate (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `01_FR-02_Login` (`POST /api/login`) | 3,118 | 2.75 | 3.0 | 5.0 | 8.00 | 28 | 17.35 | 156 | 5.00% *(401/403)* |
| `02_FR-11_Get_My_Orders` (`GET /api/orders/my-orders`) | 2,928 | 2.24 | 2.0 | 4.0 | 6.00 | 11 | 16.37 | 0 | 0.00% |
| `03_FR-10_Cancel_Order` (`PUT /api/orders/:id/cancel`) | 2,884 | 5.68 | 5.0 | 9.0 | 11.00 | 17 | 16.23 | 0 | 0.00% |
| **Total** | **8,930** | **3.53** | **3.0** | **8.0** | **10.00** | **28** | **49.69** | **156** | **1.75%** |

#### D. Endurance / Soak Test (`20 VUs`, Ramp-up `60s`, Duration `720s / 12 phút`)

| API Endpoint | Samples | Avg (ms) | Median (ms) | p95 (ms) | p99 (ms) | Max (ms) | Throughput (RPS) | Errors | Error Rate (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `01_FR-02_Login` (`POST /api/login`) | 1,739 | 4.04 | 4.0 | 7.0 | 10.00 | 20 | 2.42 | 0 | 0.00% |
| `02_FR-11_Get_My_Orders` (`GET /api/orders/my-orders`) | 1,732 | 3.29 | 3.0 | 5.0 | 7.00 | 17 | 2.41 | 0 | 0.00% |
| `03_FR-10_Cancel_Order` (`PUT /api/orders/:id/cancel`) | 1,695 | 8.97 | 9.0 | 13.0 | 18.00 | 49 | 2.38 | 0 | 0.00% |
| **Total** | **5,166** | **5.41** | **4.0** | **11.0** | **16.00** | **49** | **7.18** | **0** | **0.00%** |

---

## 2. Phân Tích Hành Vi Hệ Thống Dưới Tải, Điểm Nghẽn & Nguyên Nhân Lỗi

### 2.1. Hành Vi Hệ Thống Theo Diễn Tiến Thời Gian

#### 1) Load Test — Đường chuẩn ổn định (Baseline)
- Trong pha giữ tải ổn định (`30s – 150s`, `25 VUs`), thông lượng duy trì phẳng ở mức **`9.38 – 9.45 RPS`**, `p95` ổn định `9 – 10 ms`, `Max` chỉ `25 ms` (xuất hiện ở pha khởi động `0 – 30s`).
- Không có bất kỳ lỗi nào (`0 / 1,285`), chứng minh hệ thống xử lý dư dả mức tải thường nhật `25 VUs`.

#### 2) Stress Test — Mở rộng tuyến tính, chưa chạm điểm gãy ở `120 VUs`

| Giai đoạn | Số VUs | Samples | Throughput (RPS) | Avg (ms) | p95 (ms) | Max (ms) | Lỗi `401/403` | Lỗi `5xx` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `0 – 60s` | `0 → 40` | 844 | 14.08 | 4.21 | 9.0 | 26 | 15 | 0 |
| `60 – 120s` | `40 → 80` | 2,445 | 40.83 | 3.58 | 8.0 | 13 | 43 | 0 |
| `120 – 180s` | `80 → 120` | 4,020 | 67.04 | 2.93 | 7.0 | 12 | 69 | 0 |
| `180 – 240s` *(Đỉnh)* | **`120`** | 4,788 | **80.01** | **2.61** | **6.0** | 15 | 84 | **0** |

- **Nhận xét:** Khi tăng tải lên `120 VUs`, thông lượng tăng tuyến tính gần như lý tưởng từ `14.08` lên **`80.01 RPS`** mà độ trễ `p95` không hề tăng (ngược lại giảm từ `9 ms` xuống `6 ms`) và không xuất hiện lỗi `5xx` hay `SQLITE_BUSY`. Điều này cho thấy **điểm bão hòa (Saturation Point) và điểm gãy (Breaking Point) của SUT hiện tại nằm trên mức `120 VUs` (`> 80 RPS`)**.

#### 3) Spike Test — Chịu đột biến `12x` tốt và phục hồi tức thì

| Giai đoạn | Số VUs | Samples | Throughput (RPS) | Avg (ms) | p95 (ms) | Max (ms) | Lỗi `401/403` | Lỗi `5xx` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `0 – 40s` *(Baseline)* | `10` | 362 | 9.07 | 4.39 | 9.0 | 28 | 6 | 0 |
| `40 – 50s` *(Spike Up)* | `10 → 120` | 727 | 72.74 | 3.51 | 7.0 | 11 | 14 | 0 |
| `50 – 110s` *(Spike Hold)* | **`120`** | 7,135 | **119.03** | **3.43** | **7.0** | 17 | 124 | **0** |
| `110 – 120s` *(Spike Drop)* | `120 → 10` | 102 | 10.33 | 3.37 | 7.0 | 9 | 2 | 0 |
| `120 – 180s` *(Recovery)* | **`10`** | 604 | **10.13** | **4.23** | **9.0** | 13 | 10 | **0** |

- **Nhận xét:** Khi lưu lượng tăng vọt từ `9.07 RPS` lên đỉnh **`119.03 RPS`** (gấp **13.1 lần**) chỉ trong `10 giây`, backend Node.js không bị treo kết nối hay crash (`0` lỗi `5xx`, `Max = 17 ms`). Ngay khi hạ tải về `10 VUs` ở giây 120, độ trễ `p95` lập tức quay về đúng mức nền `9.0 ms` (**thời gian phục hồi = `0 giây`**, vượt xa tiêu chí `≤ 30 giây`).

#### 4) Endurance / Soak Test (`12 phút`) — Không suy giảm độ trễ theo thời gian

| API Endpoint | Đầu kỳ (`Phút 1–4`) `Avg / p95` | Giữa kỳ (`Phút 4–8`) `Avg / p95` | Cuối kỳ (`Phút 8–12`) `Avg / p95` | Độ suy giảm `p95` (Đầu → Cuối) |
| :--- | :---: | :---: | :---: | :---: |
| `01_FR-02_Login` | `4.26 / 7 ms` | `3.98 / 7 ms` | `3.71 / 6 ms` | **-14.3%** *(không suy giảm)* |
| `02_FR-11_Get_My_Orders` | `3.48 / 6 ms` | `3.24 / 5 ms` | `3.08 / 5 ms` | **-16.7%** *(không suy giảm)* |
| `03_FR-10_Cancel_Order` | `9.09 / 14 ms` | `9.04 / 14 ms` | `8.62 / 12 ms` | **-14.3%** *(không suy giảm)* |
| **Tổng hệ thống (Throughput)** | **`7.47 RPS`** (`5.60 / 11 ms`) | **`7.46 RPS`** (`5.42 / 11 ms`) | **`7.46 RPS`** (`5.09 / 10 ms`) | **-9.1%** *(ổn định tuyệt đối)* |

- **Nhận xét:** Thông lượng phẳng hoàn toàn trong 11 phút steady-state (`7.47 → 7.46 → 7.46 RPS`), `Error Rate = 0.00%`, không có dấu hiệu suy giảm độ trễ hay tắc nghẽn tích tụ theo thời gian. Gai `Max = 49 ms` chỉ xuất hiện đơn lẻ trong pha khởi động (`0 – 60s`) khi SQLite ghi đĩa và V8 làm nóng JIT.

#### 5) Giải thích hiện tượng độ trễ trung bình ở tải cao (Stress/Spike) thấp hơn tải thấp (Load/Endurance)
- Ở tải thấp (`7 – 9 RPS`), CPU laptop thường hạ xung nhịp về chế độ tiết kiệm điện (Power Saving / P-states) và chu kỳ đánh thức tiến trình dài hơn; khi tải tăng mạnh (`50 – 119 RPS`), CPU duy trì xung nhịp cao (Turbo Boost), V8 JIT giữ hot-path ở trạng thái tối ưu và trang dữ liệu SQLite nằm nóng trong OS Page Cache.
- Ngoài ra, ở Stress & Spike, nhóm `5%` tài khoản bị khóa `403` thoát sớm ngay sau câu lệnh `SELECT` đầu tiên (bỏ qua bước `UPDATE` và `jwt.sign`), giúp kéo nhẹ thời gian trung bình của `POST /api/login` xuống.

---

### 2.2. Các Điểm Nghẽn (Bottlenecks) & Rủi Ro Kiến Trúc

1. **Điểm nghẽn hiệu năng chính (#1) — `PUT /api/orders/:id/cancel` (`FR-10` — Transactional):**
   - Trong cả 4 kịch bản, đây luôn là API chậm nhất: `Avg` từ **`4.91 – 8.97 ms`**, `p95` từ **`8 – 13 ms`**, `Max` lên đến **`49 ms`** — **chậm gấp `2.2x – 2.7x` so với `GET /api/orders/my-orders`** (`1.86 – 3.29 ms`) và **gấp `~2.1x` so với `POST /api/login`** (`2.37 – 4.04 ms`).
   - **Nguyên nhân gốc trong mã nguồn ([server.js](file:///d:/23-24/Year%20IV/1st%20Semester/KCPM/Project-App/eshop-sut/backend/server.js#L321-L342)):**
     - Mỗi request thực hiện **2 câu truy vấn nối tiếp** (`SELECT * FROM orders WHERE id = ? AND user_id = ?` → kiểm tra trạng thái → `UPDATE orders SET status = 'canceled' WHERE id = ?`) bên cạnh bước xác minh JWT.
     - SQLite đang chạy ở chế độ **Rollback Journal mặc định** (chưa bật `PRAGMA journal_mode = WAL` và chưa cấu hình `PRAGMA busy_timeout`), khiến mỗi thao tác `UPDATE` phải chiếm **khóa ghi độc quyền toàn file (File-level Exclusive Lock)** và thực hiện đồng bộ đĩa (`fsync`). Khi số lượng concurrent writes vượt ngưỡng cao hơn (ví dụ `> 200–300 RPS`), đây sẽ là vị trí đầu tiên phát sinh lỗi `SQLITE_BUSY: database is locked`.
2. **Điểm nghẽn tiềm ẩn theo quy mô dữ liệu (#2) — Thiếu Index CSDL ([database.js](file:///d:/23-24/Year%20IV/1st%20Semester/KCPM/Project-App/eshop-sut/backend/database.js#L50-L81)):**
   - Bảng `orders` chưa có chỉ mục (Index) trên cột `user_id` và bảng `users` chưa có Index trên `email`.
   - Mọi lệnh `GET /api/orders/my-orders` (`WHERE user_id = ? ORDER BY id DESC`) và `POST /api/login` (`WHERE email = ?`) đều phải quét toàn bảng (**Full Table Scan**). Hiện tại bảng mới có `122` users và `4,800` orders nên độ trễ chỉ `2 – 3 ms`, nhưng khi dữ liệu thực tế tăng lên `100,000+` đơn hàng, API đọc sẽ chậm đi tuyến tính theo $O(N)$.
3. **Điểm nghẽn CPU tiềm ẩn khi chuẩn hóa bảo mật (#3) — Mật khẩu đang lưu Plaintext (`SEC-01`):**
   - Trong [server.js](file:///d:/23-24/Year%20IV/1st%20Semester/KCPM/Project-App/eshop-sut/backend/server.js#L46), `POST /api/login` đang so sánh chuỗi thuần `user.password === password` nên chỉ mất `2.37 – 4.04 ms`. Khi khắc phục lỗ hổng bảo mật bằng `bcrypt` / `argon2` (tốn `50 – 150 ms` CPU/request trên Event Loop đơn luồng của Node.js), `POST /api/login` sẽ nhanh chóng trở thành điểm nghẽn CPU chính ở mức tải `30 – 50 RPS`.

---

### 2.3. Phân Tích Nguyên Nhân Các Lỗi Xuất Hiện Trong Log

| Kịch bản | API phát sinh lỗi | Mã HTTP | Số lượng | Tỷ lệ trên API | Khoảng thời gian xuất hiện | Nguyên nhân chính xác |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Load** | *(Không có)* | — | `0` | `0.00%` | — | 100% tài khoản hợp lệ, hệ thống ổn định. |
| **Endurance** | *(Không có)* | — | `0` | `0.00%` | — | 100% tài khoản hợp lệ, `4,800` đơn đủ cho `1,695` lần hủy. |
| **Stress** | `01_FR-02_Login` | **`401`** | `18` | `0.43%` | `13.4s–53.2s` (`12`) & `222.7s–235.0s` (`6`) | 6 tài khoản (5% CSV) gửi sai mật khẩu → phản hồi `Unauthorized`. |
| **Stress** | `01_FR-02_Login` | **`403`** | `193` | `4.58%` | `54.9s – 239.6s` | 6 tài khoản sai mật khẩu bị khóa → phản hồi `Forbidden`. |
| **Spike** | `01_FR-02_Login` | **`401`** | `12` | `0.38%` | `8.9s – 45.3s` | 6 tài khoản (5% CSV) gửi sai mật khẩu (`6 × 2 = 12` lần trước khi khóa). |
| **Spike** | `01_FR-02_Login` | **`403`** | `144` | `4.62%` | `45.9s – 174.9s` | 6 tài khoản bị khóa suốt `180s` còn lại của bài test. |

#### Phát hiện quan trọng từ dữ liệu log `.jtl` về lỗi triển khai cơ chế Lockout (`FR-02`)
Phân tích dấu thời gian của `401` và `403` kết hợp đối chiếu [server.js](file:///d:/23-24/Year%20IV/1st%20Semester/KCPM/Project-App/eshop-sut/backend/server.js#L40-L64) chứng minh **4 sai lệch nghiệp vụ so với đặc tả `FR-02`**:
1. **Khóa ngay ở lần sai thứ 2 thay vì thứ 3:** Code viết `newAttempts = user.login_attempts + 2` (tăng `+2` thay vì `+1`), nên 6 tài khoản sai trong Spike Test chỉ tạo đúng **`12` mã `401`** (`6 × 2`, từ `8.9s – 45.3s`) thay vì `18` mã (`6 × 3`) trước khi bị khóa.
2. **Thời gian khóa thực tế là `180 giây` (3 phút) thay vì `30 giây`:** Code viết `Date.now() + 180000`. Bằng chứng trong Spike Test (`180s`): sau `45.3s` không có tài khoản nào được mở khóa lại; trong Stress Test (`240s`): đợt `401` thứ 2 chỉ xuất hiện ở `222.7s – 235.0s`, **đúng `+180 giây`** sau đợt khóa `40.1s – 53.2s`.
3. **Không reset `login_attempts` khi hết thời gian khóa:** Sau khi hết `180 giây` khóa trong Stress Test (`222.7s – 235.0s`), `login_attempts` vẫn giữ giá trị `4` (chỉ reset khi đăng nhập đúng), nên chỉ cần **1 lần thử sai duy nhất** (`4 + 2 = 6 >= 3`), mỗi tài khoản lập tức bị khóa tiếp `180 giây` (vì vậy đợt 2 chỉ có đúng `6` mã `401`, tổng `12 + 6 = 18`).
4. **Mã HTTP khi bị khóa chưa chuẩn hóa:** Hệ thống trả `403 Forbidden` thay vì `423 Locked` (hoặc tách rõ mã lỗi lockout).

> *Lưu ý về chênh lệch số lượng Samples giữa 3 bước (ví dụ Load: `436 → 431 → 418`, Stress: `4,003` login thành công `→ 3,963 → 3,920`):* Đây là hành vi bình thường khi bộ lập lịch JMeter (`Duration`) ngắt các thread đang nằm giữa khoảng nghỉ `Think-time` ở giây cuối cùng — bằng chứng là `lastCancelSec` đạt `239.9s` (Stress) và `179.4s` (Spike), xác nhận không có luồng nào bị gián đoạn vì thiếu đơn `pending`.

---

## 3. Đề Xuất Ngưỡng Hiệu Năng (SLA / Performance Thresholds)

Dựa trên kết quả thực đo rất tốt trên SUT hiện tại (`p95 = 4 – 13 ms`, đỉnh `119 RPS`, `0%` lỗi hệ thống) và có xét đến biên an toàn vận hành (biến động CPU/Disk I/O, quy mô dữ liệu lớn hơn và khi áp dụng `bcrypt` bảo mật), đề xuất 2 bộ ngưỡng SLA rõ ràng:

### 3.1. Ngưỡng SLA Cho Môi Trường SUT Hiện Tại (Local / Staging — CI Regression Gate)

Áp dụng biên an toàn `3x – 5x` so với giá trị thực đo cao nhất để bắt sớm mọi hồi quy hiệu năng (performance regression):

| API / Chỉ số | Ngưỡng `p95` (Target) | Ngưỡng `p99` (Warning) | Ngưỡng `Max` (Hard Limit) | System Error Rate (`5xx`) | Ghi chú cơ sở thực đo |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `POST /api/login` (`FR-02`) | **`≤ 25 ms`** | `≤ 50 ms` | `≤ 150 ms` | `< 0.1%` | Thực đo: `p95 = 4–7 ms`, `Max = 28 ms` |
| `GET /api/orders/my-orders` (`FR-11`) | **`≤ 20 ms`** | `≤ 40 ms` | `≤ 100 ms` | `< 0.1%` | Thực đo: `p95 = 4–5 ms`, `Max = 17 ms` |
| `PUT /api/orders/:id/cancel` (`FR-10`) | **`≤ 50 ms`** | `≤ 100 ms` | `≤ 250 ms` | `< 0.1%` | Thực đo: `p95 = 8–13 ms`, `Max = 49 ms` |
| **Tổng luồng E2E (`Total`)** | **`≤ 40 ms`** | **`≤ 80 ms`** | **`≤ 250 ms`** | **`< 0.5%`** | Thực đo: `p95 = 7–11 ms`, `Max = 49 ms` |
| **Throughput tối thiểu (Peak)** | **`≥ 80 RPS`** *(Stress)* / **`≥ 100 RPS`** *(Spike)* | — | — | — | Thực đo: Stress `80.01 RPS`, Spike `119.03 RPS` |
| **Endurance Degradation (12p)** | **`< 15%`** *(chênh lệch `p95` đầu vs cuối)* | — | — | **`0.0%`** | Thực đo: `-9.1%` đến `-16.7%` (ổn định) |
| **Spike Recovery Time** | **`≤ 15 giây`** *(về lại `p95` baseline)* | — | — | **`< 0.5%`** | Thực đo: `0 giây` (phục hồi tức thì) |

### 3.2. Ngưỡng SLA Khuyến Nghị Cho Production (Sau Khi Áp Dụng `bcrypt`, Mạng Internet & CSDL Lớn)

| API / Chỉ số | `p95` SLA | `p99` SLA | `System Error Rate (5xx)` | Throughput Mục Tiêu | Lý do điều chỉnh |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `POST /api/login` (`FR-02`) | **`≤ 300 ms`** | `≤ 500 ms` | `< 0.1%` | `≥ 20 RPS` | Dự phòng `50 – 150 ms` CPU cho `bcrypt` (cost 10) + độ trễ mạng |
| `GET /api/orders/my-orders` (`FR-11`) | **`≤ 150 ms`** | `≤ 300 ms` | `< 0.1%` | `≥ 50 RPS` | Yêu cầu có Index `orders(user_id)` + phân trang (`LIMIT/OFFSET`) |
| `PUT /api/orders/:id/cancel` (`FR-10`) | **`≤ 250 ms`** | `≤ 500 ms` | `< 0.1%` | `≥ 25 RPS` | Yêu cầu bật SQLite `WAL` mode hoặc chuyển sang PostgreSQL/MySQL |
| **Endurance & Availability** | Degradation `< 20%` | — | **`≥ 99.9%` uptime** | Duy trì ổn định `≥ 30 VUs` | Bảo đảm không leak RAM/connection khi chạy dài hạn |

---

## 4. Khuyến Nghị Tối Ưu Hóa Hệ Thống

1. **[P0 — CSDL / Concurrency]** Bật chế độ **`PRAGMA journal_mode = WAL;`** và **`PRAGMA busy_timeout = 5000;`** trong `backend/database.js` để cho phép đọc/ghi đồng thời tốt hơn và giảm mạnh độ trễ cho `PUT /api/orders/:id/cancel` (`FR-10`).
2. **[P0 — Sửa lỗi nghiệp vụ `FR-02`]** Sửa `login_attempts + 1` (thay vì `+ 2`), đặt thời gian khóa đúng `30,000 ms` (thay vì `180,000 ms`), reset `login_attempts = 0` khi hết hạn khóa, và thống nhất mã HTTP khi bị khóa.
3. **[P1 — Tối ưu truy vấn]** Thêm Index `CREATE INDEX idx_orders_user_id ON orders(user_id);` và `CREATE UNIQUE INDEX idx_users_email ON users(email);` để tránh Full Table Scan khi dữ liệu tăng trưởng.
4. **[P1 — Bảo mật & Tải CPU]** Khi nâng cấp mật khẩu sang `bcrypt` (`SEC-01`), dùng phiên bản bất đồng bộ (`bcrypt.compare` async trên libuv threadpool) và chạy kiểm thử Stress lại để xác định lại giới hạn CPU thực tế.
5. **[P2 — Mở rộng kịch bản Stress]** Do mức `120 VUs` hiện chưa chạm điểm gãy, đề xuất chạy thêm một bài **Breakpoint Stress Test** (tăng tới `250 – 400 VUs` với `Think-time = 0 – 0.5s`) nếu cần đo chính xác trần RPS tối đa của máy cá nhân.
