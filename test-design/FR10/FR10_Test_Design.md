# Thiết kế Kiểm thử (Test Design) - FR-10: Trạng thái Đơn hàng (Order State Machine)

**Tài liệu tham chiếu:** [README.md](../../README.md) (Mục FR-10, kết hợp các ràng buộc liên quan tại FR-11, FR-12, FR-18, FR-20, FR-21, SEC-02, SEC-03)
**Phương pháp:** Equivalence Partitioning (Domain Testing) & Boundary Value Analysis (BVA)

---

## Step 1: Identify Variables, Constraints, and Code Verification Points

Dựa trên đặc tả yêu cầu của tính năng **FR-10: Trạng thái Đơn hàng (Order State Machine)** và các yêu cầu giao thoa (Phân quyền, GUI, Bảo mật), dưới đây là bảng tổng hợp các biến đầu vào, biến trạng thái, ràng buộc đầu ra/GUI và các điểm cần đối chiếu với mã nguồn thực tế (SUT):

### 1.1. Bảng tổng hợp các chiều kiểm thử (Testable Dimensions)

| Phân loại | Tên biến / Chiều kiểm thử | Kiểu dữ liệu / Vị trí | Ràng buộc theo Đặc tả (SRS) | Điểm cần xác minh trên SUT (Implicit / Proposed Constraints) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Input Variables** | `order_id` (Mã đơn hàng) | Path Parameter / Body Parameter | Phải là mã đơn hàng hợp lệ đang tồn tại trong CSDL. | `(Proposed: Kiểu số nguyên dương Integer ID; kiểm tra hành vi khi truyền ID không tồn tại -> 404 Not Found, ID âm, chuỗi ký tự hoặc SQLi payload)` |
| **1. Input Variables** | `status` (Trạng thái đích / Hành động chuyển trạng thái) | Body Parameter (`status`) hoặc Action Endpoint (vd: `/cancel`, `/status`) | Chỉ chấp nhận các giá trị thuộc tập 5 trạng thái hợp lệ: `pending`, `confirmed`, `shipping`, `delivered`, `canceled`. | `(Proposed: Kiểm tra tên trường JSON chính xác trong API Backend - vd: { "status": "..." } hay endpoint riêng biệt cho User hủy đơn PUT/POST /api/orders/:id/cancel vs Admin cập nhật PUT /api/admin/orders/:id/status; kiểm tra phân biệt hoa thường Case-Sensitivity như "CONFIRMED", chuỗi rỗng "", null, hoặc trạng thái ngoài danh mục)` |
| **1. Input Variables** | `Authorization` (JWT Token & Role) | HTTP Header (`Authorization: Bearer <token>`) | - **Admin** (`role = 'admin'`): Được phép chuyển đổi `pending -> confirmed`, `confirmed -> shipping`, `shipping -> delivered`, và hủy đơn `pending -> canceled`, `confirmed -> canceled` (hoặc thao tác khi `shipping`).<br>- **User** (`role = 'user'`): Chỉ được phép tự hủy đơn (`-> canceled`) khi đơn đang ở `pending` hoặc `confirmed`. Không được hủy khi đang `shipping`. | `(Proposed: Xác minh quyền sở hữu đơn hàng IDOR - User A có thể gọi API hủy đơn hàng của User B hay không; kiểm tra khi không gửi Token, Token hết hạn, hoặc Token giả mạo)` |
| **2. State Variables** | `current_status` (Trạng thái hiện tại của đơn hàng) | Database State (`orders.status`) | Đơn hàng phải nằm ở 1 trong 5 trạng thái: `pending`, `confirmed`, `shipping`, `delivered`, `canceled`. | `(Proposed: Trạng thái khởi tạo mặc định ngay sau khi Checkout thành công ở FR-08 là 'pending')` |
| **2. State Variables** | `state_transition` (Quy tắc chuyển tiếp trạng thái) | State Machine Logic | - Hợp lệ tiến: `pending -> confirmed -> shipping -> delivered`<br>- Hợp lệ hủy: `pending -> canceled`, `confirmed -> canceled`<br>- Trạng thái kết thúc (Final States): `delivered` và `canceled` không được chuyển sang bất kỳ trạng thái nào khác.<br>- Chuyển đổi nhảy cóc (vd: `pending -> shipping`, `pending -> delivered`, `confirmed -> delivered`) hoặc lùi trạng thái (vd: `shipping -> confirmed`, `confirmed -> pending`) đều không hợp lệ. | `(Proposed: Khi Admin thao tác trên đơn đang 'shipping', đặc tả ghi "Khi đơn hàng đã ở trạng thái shipping, User không được phép tự hủy - chỉ Admin mới có thể thao tác". Cần xác minh trên SUT xem Admin có được phép chuyển 'shipping -> canceled' hay chỉ được chuyển 'shipping -> delivered')` |
| **3. Output & GUI Constraints** | Phản hồi API (HTTP Status & Error Message) | HTTP Response (JSON) | Mọi chuyển đổi không hợp lệ phải trả về lỗi với thông báo phù hợp. | `(Proposed: HTTP 200 OK cho chuyển đổi hợp lệ; HTTP 400 Bad Request cho chuyển đổi sai quy tắc State Machine; HTTP 401/403 cho vi phạm xác thực/phân quyền; HTTP 404 khi không tìm thấy đơn hàng)` |
| **3. Output & GUI Constraints** | Hiển thị trạng thái & Nút thao tác trên UI (Web User, Web Admin, Mobile) | Frontend Web (`:5173`), Web Admin (`:5174`), Mobile App | - Trạng thái hiển thị phải được dịch sang **tiếng Việt** rõ ràng và **phân biệt màu sắc** (FR-11, FR-21).<br>- Nút Hủy đơn hàng (hành động hủy bỏ/nguy hiểm) phải dùng **màu đỏ** (FR-21).<br>- Trên giao diện User/Mobile: Ẩn hoặc vô hiệu hóa (disable) nút "Hủy đơn" khi trạng thái là `shipping`, `delivered`, hoặc `canceled` (FR-10, FR-20). | `(Proposed: Kiểm tra bảng ánh xạ dịch tiếng Việt chính xác trên UI cho 5 trạng thái: Chờ xác nhận / Đã xác nhận / Đang giao hàng / Đã giao hàng / Đã hủy; kiểm tra xem Web Admin dùng Dropdown select hay các nút bấm chuyển trạng thái)` |
| **3. Output & GUI Constraints** | Tác động liên kết đến Doanh thu Dashboard (Cross-feature) | Database / Admin Dashboard (FR-13) | Chỉ các đơn hàng chuyển sang trạng thái kết thúc `delivered` mới được cộng `total_amount` vào Tổng doanh thu trên Dashboard. | `(Proposed: Kiểm tra khi đơn chuyển sang 'canceled' hoặc đang ở 'pending'/'confirmed'/'shipping' thì tổng doanh thu không bao gồm đơn đó)` |

---

### 1.2. Tóm tắt Ma trận Chuyển trạng thái theo Đặc tả (State Transition Matrix)

Để chuẩn bị cho Bước 2 (Phân vùng tương đương) và Bước 3 (Phân tích giá trị biên), ma trận dưới đây mô tả tính hợp lệ của từng cặp `(Trạng thái hiện tại x Trạng thái đích x Vai trò)`:

| Trạng thái hiện tại (`current_status`) | Đích: `pending` | Đích: `confirmed` | Đích: `shipping` | Đích: `delivered` | Đích: `canceled` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`pending`** | Không hợp lệ (Self-loop) | **Hợp lệ** (Chỉ Admin) | Không hợp lệ (Nhảy cóc) | Không hợp lệ (Nhảy cóc) | **Hợp lệ** (User sở hữu / Admin) |
| **`confirmed`** | Không hợp lệ (Lùi trạng thái) | Không hợp lệ (Self-loop) | **Hợp lệ** (Chỉ Admin) | Không hợp lệ (Nhảy cóc) | **Hợp lệ** (User sở hữu / Admin) |
| **`shipping`** | Không hợp lệ (Lùi trạng thái) | Không hợp lệ (Lùi trạng thái) | Không hợp lệ (Self-loop) | **Hợp lệ** (Chỉ Admin) | **User: Bị cấm**<br>*(Admin: Cần xác minh SUT)* |
| **`delivered`** *(Final)* | Không hợp lệ (Trạng thái cuối) | Không hợp lệ (Trạng thái cuối) | Không hợp lệ (Trạng thái cuối) | Không hợp lệ (Trạng thái cuối) | Không hợp lệ (Trạng thái cuối) |
| **`canceled`** *(Final)* | Không hợp lệ (Trạng thái cuối) | Không hợp lệ (Trạng thái cuối) | Không hợp lệ (Trạng thái cuối) | Không hợp lệ (Trạng thái cuối) | Không hợp lệ (Trạng thái cuối) |


---

## Step 2: Equivalence Partitioning (Domain Testing)

### 2.1. Giải thích Logic Phân vùng Tương đương (Partitioning Logic)

Dựa trên các biến và ràng buộc đã xác định ở Step 1, miền giá trị của tính năng **FR-10 (Trạng thái Đơn hàng)** được chia thành các phân vùng tương đương độc lập (mutually exclusive sub-domains) theo 5 chiều kiểm thử chính:

1. **Chiều `state_transition` kết hợp `role` (Luồng chuyển đổi trạng thái x Phân quyền)**:
   - **Phân vùng Hợp lệ (EP-Valid)**:
     - Luồng tiến chuẩn của Admin: `pending -> confirmed`, `confirmed -> shipping`, `shipping -> delivered`.
     - Luồng hủy đơn của Admin: `pending -> canceled`, `confirmed -> canceled`.
     - Luồng tự hủy đơn của User (chủ sở hữu đơn hàng): `pending -> canceled`, `confirmed -> canceled`.
   - **Phân vùng Không hợp lệ (EP-Invalid)**:
     - **Chuyển đổi nhảy cóc (Skip-step transitions)**: Bỏ qua bước trung gian trong quy trình (`pending -> shipping`, `pending -> delivered`, `confirmed -> delivered`).
     - **Chuyển đổi lùi (Backward transitions)**: Đi ngược chiều quy trình (`confirmed -> pending`, `shipping -> confirmed`, `shipping -> pending`).
     - **Chuyển đổi từ trạng thái kết thúc (Transitions from Final States)**: Thao tác trên đơn hàng đã `delivered` hoặc `canceled` sang bất kỳ trạng thái nào khác.
     - **Chuyển đổi lặp (Self-loop transitions)**: Chuyển về chính trạng thái hiện tại (`pending -> pending`, `confirmed -> confirmed`, `shipping -> shipping`).
     - **Vi phạm quyền hủy ở trạng thái `shipping`**: User tự ý hủy đơn hàng khi đơn đã chuyển sang `shipping -> canceled` (`(Proposed: Đối với Admin chuyển shipping -> canceled, tách thành 1 phân vùng kiểm chứng thực tế trên SUT xem hệ thống cho phép Admin can thiệp hủy hay từ chối theo sơ đồ ASCII)`).
     - **User thực hiện quyền của Admin**: User cố tình gọi API chuyển trạng thái tiến (`-> confirmed`, `-> shipping`, `-> delivered`).

2. **Chiều `status` (Giá trị tham số trạng thái đích trong Payload)**:
   - **EP-Valid**: Giá trị chuỗi khớp chính xác (exact match, lowercase) với 1 trong 5 trạng thái: `"pending"`, `"confirmed"`, `"shipping"`, `"delivered"`, `"canceled"`.
   - **EP-Invalid**:
     - Giá trị chuỗi không thuộc tập hợp trạng thái (vd: `"processing"`, `"returned"`, `"refunded"`).
     - Sai khác định dạng chữ hoa/chữ thường hoặc khoảng trắng thừa (vd: `"CONFIRMED"`, `"Confirmed"`, `" confirmed "`).
     - Rỗng hoặc thiếu trường (`""`, `null`, `undefined`, `{}`).
     - Sai kiểu dữ liệu (số `123`, boolean `true`, mảng `["confirmed"]`, object `{}`).

3. **Chiều `order_id` (Định danh đơn hàng)**:
   - **EP-Valid**: Mã đơn hàng là số nguyên dương tồn tại trong CSDL.
   - **EP-Invalid**: Mã đơn hàng là số nguyên dương nhưng không tồn tại trong CSDL (vd: `999999`), số không hoặc số âm (`0`, `-1`), hoặc chuỗi không phải số (`"abc"`).

4. **Chiều Bảo mật & Kiểm soát truy cập (Security & Cross-Cutting Partitions)**:
   - **Xác thực (Authentication - SEC-02)**: Gửi yêu cầu không có JWT Token, hoặc Token sai/hết hạn.
   - **Phân quyền & IDOR (Authorization & Ownership - SEC-03, FR-11)**: User A gửi yêu cầu hủy đơn hàng thuộc sở hữu của User B (Horizontal Privilege Escalation / IDOR); hoặc User giả mạo/inject trường `role: "admin"` trong payload.
   - **Injection (SEC-04, SEC-05)**: Truyền SQL Injection payload vào `order_id` hoặc `status`, hoặc XSS payload vào tham số trạng thái.

5. **Chiều Hiển thị Giao diện & Liên kết Doanh thu (GUI & Cross-Feature Constraints)**:
   - **EP-Valid**: Hiển thị đúng nhãn tiếng Việt, màu sắc phân biệt cho 5 trạng thái (FR-11), nút Hủy màu đỏ (FR-21), ẩn/khóa nút hủy trên giao diện User/Mobile khi đơn ở `shipping`/`delivered`/`canceled` (FR-10, FR-20), và chỉ cộng doanh thu Dashboard khi đơn đạt `delivered` (FR-13).

---

### 2.2. Bảng Phân vùng Tương đương (Equivalence Partitioning Table)

| Partition ID | Variable / Dimension | Partition Type | Condition / Sub-domain Description | Representative Sample Value | Expected System Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **EP-FR10-01** | `state_transition` (Admin Forward) | Valid | Admin xác nhận đơn hàng mới tạo (`pending -> confirmed`) | `role="admin"`, `current="pending"`, `target="confirmed"` | HTTP 200 OK; trạng thái đơn hàng trong CSDL cập nhật thành `"confirmed"`. |
| **EP-FR10-02** | `state_transition` (Admin Forward) | Valid | Admin chuyển đơn hàng đã xác nhận sang đang giao (`confirmed -> shipping`) | `role="admin"`, `current="confirmed"`, `target="shipping"` | HTTP 200 OK; trạng thái đơn hàng cập nhật thành `"shipping"`. |
| **EP-FR10-03** | `state_transition` (Admin Forward) | Valid | Admin hoàn tất đơn hàng đang giao (`shipping -> delivered`) | `role="admin"`, `current="shipping"`, `target="delivered"` | HTTP 200 OK; trạng thái đơn hàng cập nhật thành `"delivered"` (Final State); cộng `total_amount` vào doanh thu Dashboard (FR-13). |
| **EP-FR10-04** | `state_transition` (Admin Cancel) | Valid | Admin hủy đơn hàng khi đang ở `pending` hoặc `confirmed` | `role="admin"`, `current="pending"` (hoặc `"confirmed"`), `target="canceled"` | HTTP 200 OK; trạng thái đơn hàng cập nhật thành `"canceled"` (Final State). |
| **EP-FR10-05** | `state_transition` (User Cancel) | Valid | User (chủ đơn hàng) tự hủy đơn khi đang ở `pending` | `role="user"` (Owner), `current="pending"`, `target="canceled"` | HTTP 200 OK; trạng thái đơn hàng cập nhật thành `"canceled"`. |
| **EP-FR10-06** | `state_transition` (User Cancel) | Valid | User (chủ đơn hàng) tự hủy đơn khi đang ở `confirmed` | `role="user"` (Owner), `current="confirmed"`, `target="canceled"` | HTTP 200 OK; trạng thái đơn hàng cập nhật thành `"canceled"`. |
| **EP-FR10-07** | `state_transition` (Skip-step) | Invalid | Chuyển trạng thái nhảy cóc bỏ qua bước trung gian (`pending -> shipping`, `pending -> delivered`, `confirmed -> delivered`) | `role="admin"`, `current="pending"`, `target="shipping"` (hoặc `"delivered"`) | HTTP 400 Bad Request; trả về thông báo lỗi chuyển trạng thái không hợp lệ; giữ nguyên trạng thái cũ. |
| **EP-FR10-08** | `state_transition` (Backward) | Invalid | Chuyển lùi trạng thái về bước trước đó (`confirmed -> pending`, `shipping -> confirmed`, `shipping -> pending`) | `role="admin"`, `current="shipping"`, `target="confirmed"` | HTTP 400 Bad Request; từ chối chuyển lùi trạng thái; giữ nguyên trạng thái `"shipping"`. |
| **EP-FR10-09** | `state_transition` (From Final State `delivered`) | Invalid | Chuyển từ trạng thái kết thúc `delivered` sang bất kỳ trạng thái nào khác (`pending`, `confirmed`, `shipping`, `canceled`) | `role="admin"`, `current="delivered"`, `target="canceled"` (hoặc `"shipping"`) | HTTP 400 Bad Request; từ chối thao tác vì `"delivered"` là trạng thái kết thúc; trả về thông báo lỗi phù hợp. |
| **EP-FR10-10** | `state_transition` (From Final State `canceled`) | Invalid | Chuyển từ trạng thái kết thúc `canceled` sang bất kỳ trạng thái nào khác (`pending`, `confirmed`, `shipping`, `delivered`) | `role="admin"`, `current="canceled"`, `target="confirmed"` (hoặc `"delivered"`) | HTTP 400 Bad Request; từ chối khôi phục/chuyển tiếp đơn đã hủy; giữ nguyên `"canceled"`. |
| **EP-FR10-11** | `state_transition` (Self-loop) | Invalid | Chuyển về chính trạng thái hiện tại của đơn hàng (`pending -> pending`, `confirmed -> confirmed`, `shipping -> shipping`) | `role="admin"`, `current="confirmed"`, `target="confirmed"` | HTTP 400 Bad Request `(Proposed: Hoặc idempotent 200 OK không gây lỗi side-effect, cần xác minh trên SUT)`. |
| **EP-FR10-12** | `state_transition` (User Cancel on `shipping`) | Invalid | User cố tình hủy đơn hàng khi đơn đã ở trạng thái `shipping` (`shipping -> canceled`) | `role="user"` (Owner), `current="shipping"`, `target="canceled"` | HTTP 400 Bad Request hoặc 403 Forbidden; từ chối cho phép User hủy đơn khi đang giao hàng; thông báo lỗi rõ ràng. |
| **EP-FR10-13** | `state_transition` (Admin Cancel on `shipping`) | Invalid / Edge | Admin thực hiện hủy đơn hàng đang ở trạng thái `shipping` (`shipping -> canceled`) | `role="admin"`, `current="shipping"`, `target="canceled"` | `(Proposed: Theo sơ đồ ASCII chỉ có mũi tên hủy từ pending/confirmed -> HTTP 400; nhưng câu mô tả ghi "Khi đơn hàng ở shipping, User không được tự hủy - chỉ Admin mới có thể thao tác" -> Cần xác minh SUT trả về 200 OK hay 400 Bad Request)`. |
| **EP-FR10-14** | `status` (Out-of-domain string) | Invalid | Giá trị `status` gửi lên không nằm trong 5 trạng thái quy định | `status="processing"` hoặc `status="completed"` | HTTP 400 Bad Request; từ chối giá trị trạng thái không hợp lệ. |
| **EP-FR10-15** | `status` (Case / Whitespace format) | Invalid | Giá trị `status` viết hoa hoặc chứa khoảng trắng thừa | `status="CONFIRMED"` hoặc `status=" confirmed "` | HTTP 400 Bad Request `(Proposed: Kiểm tra xem Backend so sánh chuỗi chặt chẽ `===` hay có `.trim().toLowerCase()`)`. |
| **EP-FR10-16** | `status` (Empty / Null / Missing) | Invalid | Trường `status` bị rỗng, `null`, hoặc không được gửi trong Body | `{ "status": "" }` hoặc `{ "status": null }` hoặc `{}` | HTTP 400 Bad Request; báo lỗi thiếu trạng thái cần cập nhật. |
| **EP-FR10-17** | `status` (Wrong Data Type) | Invalid | Trường `status` có kiểu dữ liệu không phải String (Number, Boolean, Array, Object) | `{ "status": 123 }` hoặc `{ "status": ["confirmed"] }` | HTTP 400 Bad Request; không gây crash server (500 Internal Server Error). |
| **EP-FR10-18** | `order_id` (Non-existent ID) | Invalid | Mã đơn hàng là số nguyên dương nhưng không tồn tại trong CSDL | `order_id = 999999` | HTTP 404 Not Found; trả về thông báo không tìm thấy đơn hàng. |
| **EP-FR10-19** | `order_id` (Invalid Format / Negative) | Invalid | Mã đơn hàng là số âm, số 0, hoặc chuỗi ký tự không hợp lệ | `order_id = -1`, `order_id = 0`, `order_id = "abc"` | HTTP 400 Bad Request hoặc 404 Not Found; xử lý an toàn không gây lỗi 500. |
| **EP-FR10-20** | `Authorization` (Unauthenticated / Invalid Token) | Security | Gọi API cập nhật/hủy đơn hàng khi không có JWT Token hoặc Token không hợp lệ | Header `Authorization` trống hoặc `Bearer invalid.jwt.token` | HTTP 401 Unauthorized (SEC-02). |
| **EP-FR10-21** | `Authorization` (User calling Admin Status API) | Security | Tài khoản `role="user"` gọi API của Admin để chuyển trạng thái tiến (`confirmed`, `shipping`, `delivered`) | `role="user"`, gọi `PUT /api/admin/orders/:id` với `status="delivered"` | HTTP 403 Forbidden; từ chối truy cập vì không có quyền Admin (FR-12, SEC-03). |
| **EP-FR10-22** | `Authorization` (IDOR - Cross-User Cancel) | Security | User A gọi API hủy đơn hàng (`pending`/`confirmed`) thuộc sở hữu của User B | Token của `User A`, `order_id` của `User B`, `target="canceled"` | HTTP 403 Forbidden (hoặc 404 Not Found); ngăn chặn lỗ hổng IDOR, không cho phép hủy đơn của người khác (FR-11). |
| **EP-FR10-23** | `Input Payload` (SQLi & XSS Injection) | Security | Truyền chuỗi SQL Injection hoặc XSS script vào `status` hoặc `order_id` | `status="' OR 1=1 --"` hoặc `status="<script>alert(1)</script>"` | HTTP 400 Bad Request; truy vấn dùng Parameterized Query (SEC-05), không thực thi SQLi và không lưu/render XSS (SEC-04). |
| **EP-FR10-24** | `GUI & Cross-Feature` (UI State & Labels) | Valid | Hiển thị trạng thái và nút thao tác trên Web User, Web Admin, Mobile App | Đơn hàng ở các trạng thái `pending`, `confirmed`, `shipping`, `delivered`, `canceled` | Trạng thái dịch sang tiếng Việt, phân biệt màu sắc (FR-11); nút Hủy màu đỏ (FR-21); ẩn/disable nút Hủy trên UI User/Mobile khi đơn ở `shipping`, `delivered`, `canceled` (FR-10, FR-20). |

---


---

## Step 3: Boundary Value Analysis (BVA)

### 3.1. Giải thích Logic Phân tích Giá trị Biên (Boundary Analysis Logic)

Vì tính năng **FR-10 (Order State Machine)** chủ yếu xoay quanh máy trạng thái hữu hạn (Discrete Lifecycle States) và kiểm soát truy cập theo vai trò (Role/Ownership Authorization), kết hợp với biến định danh `order_id`, việc phân tích giá trị biên (BVA) tập trung vào 4 nhóm ranh giới chính:

1. **Ranh giới Vòng đời Hủy đơn của User (User Cancellation Lifecycle Boundary)**:
   - Theo đặc tả, User được phép hủy đơn ở `pending` và `confirmed`, nhưng **bị khóa quyền hủy ngay khi đơn chạm trạng thái `shipping`** (và tiếp tục khóa ở `delivered`, `canceled`).
   - Do đó:
     - `pending` là điểm khởi đầu hợp lệ (`min` của vùng được phép hủy).
     - `confirmed` là **điểm biên hợp lệ cuối cùng** (`max` của vùng User được phép hủy).
     - `shipping` là **điểm biên không hợp lệ đầu tiên ngay sát ranh giới** (`max + 1` - vừa bước qua ranh giới giao hàng).

2. **Ranh giới Trạng thái Kết thúc (Final State / Terminal Lifecycle Boundary)**:
   - Trước khi kết thúc: `shipping` là trạng thái hoạt động cuối cùng (`max - 1` của luồng tiến) còn cho phép chuyển tiếp hợp lệ sang `delivered`.
   - Tại điểm kết thúc (`max` / Terminal State): Khi đơn hàng vừa chạm `delivered` hoặc `canceled`, mọi nỗ lực chuyển tiếp tiếp theo (`max + 1` — cố gắng đi tiếp từ trạng thái cuối như `delivered -> canceled` hoặc `canceled -> confirmed`) đều bị chặn.
   - Ranh giới cộng doanh thu Dashboard (FR-13): Đơn ở `shipping` (ngay trước khi hoàn tất) -> Doanh thu cộng thêm `0 ₫`; ngay khi chuyển sang `delivered` -> Doanh thu cộng thêm đúng `total_amount`.

3. **Ranh giới Phân quyền & Quyền sở hữu tại trạng thái nhạy cảm (Role & Ownership Authorization Boundaries)**:
   - Tại trạng thái biên `shipping`: Đối chiếu hành vi giữa `role = 'user'` (bị cấm hủy) và `role = 'admin'` (đặc tả ghi *"chỉ Admin mới có thể thao tác"*).
   - Tại các bước chuyển tiến (`pending -> confirmed`): Đối chiếu giữa `role = 'user'` (không đủ quyền) và `role = 'admin'` (đủ quyền).
   - Tại ranh giới quyền sở hữu (Ownership Edge): Cùng một đơn hàng ở trạng thái `pending`, đối chiếu giữa `user_id == order.user_id` (Chủ đơn hàng - Hợp lệ) và `user_id != order.user_id` (User khác - Bị chặn IDOR).

4. **Ranh giới Giá trị Số của `order_id` và Độ dài chuỗi `status` (Numerical & String Length Boundaries)**:
   - `order_id` (Số nguyên dương `>= 1`):
     - `min - 1`: `0` (Không hợp lệ)
     - `min`: `1` (Đơn hàng đầu tiên trong hệ thống - Hợp lệ)
     - `max`: `max_existing_id` (Đơn hàng mới nhất vừa tạo - Hợp lệ)
     - `max + 1`: `max_existing_id + 1` (Đơn hàng chưa tồn tại ngay sát ID lớn nhất - `404 Not Found`)
   - Độ dài chuỗi `status`:
     - `min - 1`: `0` ký tự (`""` - chuỗi rỗng)
     - `min` / `max` hợp lệ: Từ `7` ký tự (`"pending"`) đến `9` ký tự (`"confirmed"`, `"delivered"`).

---

### 3.2. Bảng Phân tích Giá trị Biên (Boundary Value Analysis Table)

| BVA ID | Target Boundary | Boundary Point Type | Test Value / Action | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **BVA-FR10-01** | Ranh giới User được phép hủy đơn (`pending` -> `confirmed` \| `shipping`) | `min` (Trạng thái khởi tạo đầu tiên được phép hủy) | User (Owner) gửi yêu cầu hủy đơn khi `current_status = "pending"` (`pending -> canceled`) | HTTP 200 OK; hủy đơn thành công; trạng thái chuyển sang `"canceled"`. |
| **BVA-FR10-02** | Ranh giới User được phép hủy đơn (`pending` -> `confirmed` \| `shipping`) | `max` (Trạng thái hợp lệ cuối cùng User còn được phép hủy) | User (Owner) gửi yêu cầu hủy đơn ngay khi Admin vừa xác nhận `current_status = "confirmed"` (`confirmed -> canceled`) | HTTP 200 OK; hủy đơn thành công; trạng thái chuyển sang `"canceled"`. |
| **BVA-FR10-03** | Ranh giới User được phép hủy đơn (`pending` -> `confirmed` \| `shipping`) | `max + 1` (Trạng thái đầu tiên ngay sau khi khóa quyền hủy của User) | User (Owner) gửi yêu cầu hủy đơn ngay khi đơn vừa chuyển sang `current_status = "shipping"` (`shipping -> canceled`) | HTTP 400 Bad Request (hoặc 403 Forbidden); từ chối hủy đơn; giữ nguyên trạng thái `"shipping"`; UI ẩn/khóa nút Hủy. |
| **BVA-FR10-04** | Ranh giới Vai trò tại trạng thái `shipping` (`User` vs. `Admin`) | `State/Auth Edge` (Đổi từ `role="user"` sang `role="admin"` tại điểm biên `shipping`) | Admin gửi yêu cầu thao tác trên đơn đang ở `current_status = "shipping"`:<br>1) Chuyển `shipping -> delivered`<br>2) Thử hủy `shipping -> canceled` | 1) `shipping -> delivered`: HTTP 200 OK.<br>2) `shipping -> canceled`: `(Proposed: Xác minh SUT xem Admin được phép hủy theo câu "chỉ Admin mới có thể thao tác" hay bị chặn theo sơ đồ ASCII)`. |
| **BVA-FR10-05** | Ranh giới Trạng thái Kết thúc `delivered` (Active -> Terminal State) | `max - 1` (Bước chuyển hợp lệ cuối cùng trước khi khóa đơn) | Admin chuyển đơn từ trạng thái kế cuối `current_status = "shipping"` sang `"delivered"` | HTTP 200 OK; đơn hàng chạm trạng thái kết thúc `"delivered"`. |
| **BVA-FR10-06** | Ranh giới Trạng thái Kết thúc `delivered` (Active -> Terminal State) | `max + 1` (Thao tác vượt quá trạng thái kết thúc `delivered`) | Ngay sau khi đơn đạt `current_status = "delivered"`, Admin/User gửi yêu cầu chuyển sang `"canceled"` (hoặc lùi về `"shipping"`) | HTTP 400 Bad Request; hệ thống chặn hoàn toàn mọi chuyển đổi từ trạng thái kết thúc `"delivered"`. |
| **BVA-FR10-07** | Ranh giới Trạng thái Kết thúc `canceled` (Active -> Terminal State) | `max + 1` (Thao tác vượt quá trạng thái kết thúc `canceled`) | Ngay sau khi đơn chuyển sang `current_status = "canceled"`, Admin gửi yêu cầu mở lại đơn sang `"confirmed"` hoặc `"pending"` | HTTP 400 Bad Request; hệ thống chặn hoàn toàn mọi chuyển đổi từ trạng thái kết thúc `"canceled"`. |
| **BVA-FR10-08** | Ranh giới Bước nhảy trong Chuỗi tiến (`step = 1` vs `step = 2`) | `State/Auth Edge` (Chuyển đúng 1 bước kế tiếp `step = 1` vs Nhảy cóc 2 bước `step = 2`) | Từ `current_status = "pending"`, Admin gọi chuyển sang `"shipping"` (bỏ qua 1 bước trung gian `"confirmed"`) | HTTP 400 Bad Request; từ chối chuyển đổi nhảy cóc; yêu cầu phải qua `"confirmed"` trước. |
| **BVA-FR10-09** | Ranh giới Hướng chuyển trạng thái (`step = +1` Tiến vs `step = 0` Lặp vs `step = -1` Lùi) | `State/Auth Edge` (Tại trạng thái `"confirmed"`, thử `step = 0` và `step = -1`) | Từ `current_status = "confirmed"`, Admin gọi chuyển về `"confirmed"` (`step = 0`) và lùi về `"pending"` (`step = -1`) | HTTP 400 Bad Request cho chuyển lùi `"pending"` `(và kiểm tra hành vi tại điểm biên step = 0 "confirmed -> confirmed")`. |
| **BVA-FR10-10** | Ranh giới Quyền Sở hữu Đơn hàng (Ownership Boundary) | `State/Auth Edge` (`order.user_id == token.user_id` vs `order.user_id != token.user_id`) | Đơn hàng ở trạng thái hợp lệ `"pending"` của User B (`user_id = 2`), nhưng gọi API hủy bằng Token của User A (`user_id = 1`) | HTTP 403 Forbidden (hoặc 404 Not Found); chặn truy cập chéo giữa 2 User ở ngay ranh giới ID sở hữu. |
| **BVA-FR10-11** | Ranh giới Phân quyền Chuyển trạng thái tiến (`role="user"` vs `role="admin"`) | `State/Auth Edge` (Chuyển từ User thường sang Admin trên cùng hành động `pending -> confirmed`) | Gửi yêu cầu chuyển `pending -> confirmed` với Token `role = "user"` so với Token `role = "admin"` | Với `role = "user"`: HTTP 403 Forbidden.<br>Với `role = "admin"`: HTTP 200 OK. |
| **BVA-FR10-12** | Ranh giới Ghi nhận Doanh thu Dashboard theo Trạng thái (FR-10 x FR-13) | `State/Auth Edge` (Ngay trước `delivered` tại `"shipping"` vs Ngay tại `"delivered"` vs Tại `"canceled"`) | Kiểm tra Tổng doanh thu trên `/api/admin/dashboard` khi đơn hàng (giá trị `X ₫`) ở `"shipping"`, sau đó chuyển sang `"delivered"` | Khi ở `"shipping"`: Doanh thu chưa cộng `X ₫`.<br>Ngay khi chạm `"delivered"`: Doanh thu tăng đúng `+X ₫`. |
| **BVA-FR10-13** | Ranh giới Số của `order_id` (`[1 .. max_existing_id]`) | `min - 1` (`order_id = 0`) | Gửi yêu cầu cập nhật trạng thái với `order_id = 0` | HTTP 400 Bad Request hoặc 404 Not Found. |
| **BVA-FR10-14** | Ranh giới Số của `order_id` (`[1 .. max_existing_id]`) | `min` (`order_id = 1`) | Gửi yêu cầu hợp lệ trên đơn hàng đầu tiên `order_id = 1` | HTTP 200 OK (nếu đơn `1` ở trạng thái cho phép chuyển tiếp). |
| **BVA-FR10-15** | Ranh giới Số của `order_id` (`[1 .. max_existing_id]`) | `max` (`order_id = max_existing_id`) | Tạo đơn hàng mới nhất (`max_id`) và thực hiện chuyển trạng thái hợp lệ ngay trên đơn đó | HTTP 200 OK. |
| **BVA-FR10-16** | Ranh giới Số của `order_id` (`[1 .. max_existing_id]`) | `max + 1` (`order_id = max_existing_id + 1`) | Gửi yêu cầu chuyển trạng thái cho `order_id = max_id + 1` (vừa vượt qua ID lớn nhất trong CSDL) | HTTP 404 Not Found. |
| **BVA-FR10-17** | Ranh giới Độ dài chuỗi `status` | `min - 1` (Độ dài `0` ký tự - Chuỗi rỗng `""`) | Gửi payload `{ "status": "" }` | HTTP 400 Bad Request. |

---

## Step 3: Boundary Value Analysis (BVA)

### 3.1. Giải thích Logic Phân tích Giá trị Biên (Boundary Analysis Logic)

Vì tính năng **FR-10 (Order State Machine)** chủ yếu xoay quanh máy trạng thái hữu hạn (Discrete Lifecycle States) và kiểm soát truy cập theo vai trò (Role/Ownership Authorization), kết hợp với biến định danh `order_id`, việc phân tích giá trị biên (BVA) tập trung vào 4 nhóm ranh giới chính:

1. **Ranh giới Vòng đời Hủy đơn của User (User Cancellation Lifecycle Boundary)**:
   - Theo đặc tả, User được phép hủy đơn ở `pending` và `confirmed`, nhưng **bị khóa quyền hủy ngay khi đơn chạm trạng thái `shipping`** (và tiếp tục khóa ở `delivered`, `canceled`).
   - Do đó:
     - `pending` là điểm khởi đầu hợp lệ (`min` của vùng được phép hủy).
     - `confirmed` là **điểm biên hợp lệ cuối cùng** (`max` của vùng User được phép hủy).
     - `shipping` là **điểm biên không hợp lệ đầu tiên ngay sát ranh giới** (`max + 1` - vừa bước qua ranh giới giao hàng).

2. **Ranh giới Trạng thái Kết thúc (Final State / Terminal Lifecycle Boundary)**:
   - Trước khi kết thúc: `shipping` là trạng thái hoạt động cuối cùng (`max - 1` của luồng tiến) còn cho phép chuyển tiếp hợp lệ sang `delivered`.
   - Tại điểm kết thúc (`max` / Terminal State): Khi đơn hàng vừa chạm `delivered` hoặc `canceled`, mọi nỗ lực chuyển tiếp tiếp theo (`max + 1` — cố gắng đi tiếp từ trạng thái cuối như `delivered -> canceled` hoặc `canceled -> confirmed`) đều bị chặn.
   - Ranh giới cộng doanh thu Dashboard (FR-13): Đơn ở `shipping` (ngay trước khi hoàn tất) -> Doanh thu cộng thêm `0 ₫`; ngay khi chuyển sang `delivered` -> Doanh thu cộng thêm đúng `total_amount`.

3. **Ranh giới Phân quyền & Quyền sở hữu tại trạng thái nhạy cảm (Role & Ownership Authorization Boundaries)**:
   - Tại trạng thái biên `shipping`: Đối chiếu hành vi giữa `role = 'user'` (bị cấm hủy) và `role = 'admin'` (đặc tả ghi *"chỉ Admin mới có thể thao tác"*).
   - Tại các bước chuyển tiến (`pending -> confirmed`): Đối chiếu giữa `role = 'user'` (không đủ quyền) và `role = 'admin'` (đủ quyền).
   - Tại ranh giới quyền sở hữu (Ownership Edge): Cùng một đơn hàng ở trạng thái `pending`, đối chiếu giữa `user_id == order.user_id` (Chủ đơn hàng - Hợp lệ) và `user_id != order.user_id` (User khác - Bị chặn IDOR).

4. **Ranh giới Giá trị Số của `order_id` và Độ dài chuỗi `status` (Numerical & String Length Boundaries)**:
   - `order_id` (Số nguyên dương `>= 1`):
     - `min - 1`: `0` (Không hợp lệ)
     - `min`: `1` (Đơn hàng đầu tiên trong hệ thống - Hợp lệ)
     - `max`: `max_existing_id` (Đơn hàng mới nhất vừa tạo - Hợp lệ)
     - `max + 1`: `max_existing_id + 1` (Đơn hàng chưa tồn tại ngay sát ID lớn nhất - `404 Not Found`)
   - Độ dài chuỗi `status`:
     - `min - 1`: `0` ký tự (`""` - chuỗi rỗng)
     - `min` / `max` hợp lệ: Từ `7` ký tự (`"pending"`) đến `9` ký tự (`"confirmed"`, `"delivered"`).

---

### 3.2. Bảng Phân tích Giá trị Biên (Boundary Value Analysis Table)

| BVA ID | Target Boundary | Boundary Point Type | Test Value / Action | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **BVA-FR10-01** | Ranh giới User được phép hủy đơn (`pending` -> `confirmed` \| `shipping`) | `min` (Trạng thái khởi tạo đầu tiên được phép hủy) | User (Owner) gửi yêu cầu hủy đơn khi `current_status = "pending"` (`pending -> canceled`) | HTTP 200 OK; hủy đơn thành công; trạng thái chuyển sang `"canceled"`. |
| **BVA-FR10-02** | Ranh giới User được phép hủy đơn (`pending` -> `confirmed` \| `shipping`) | `max` (Trạng thái hợp lệ cuối cùng User còn được phép hủy) | User (Owner) gửi yêu cầu hủy đơn ngay khi Admin vừa xác nhận `current_status = "confirmed"` (`confirmed -> canceled`) | HTTP 200 OK; hủy đơn thành công; trạng thái chuyển sang `"canceled"`. |
| **BVA-FR10-03** | Ranh giới User được phép hủy đơn (`pending` -> `confirmed` \| `shipping`) | `max + 1` (Trạng thái đầu tiên ngay sau khi khóa quyền hủy của User) | User (Owner) gửi yêu cầu hủy đơn ngay khi đơn vừa chuyển sang `current_status = "shipping"` (`shipping -> canceled`) | HTTP 400 Bad Request (hoặc 403 Forbidden); từ chối hủy đơn; giữ nguyên trạng thái `"shipping"`; UI ẩn/khóa nút Hủy. |
| **BVA-FR10-04** | Ranh giới Vai trò tại trạng thái `shipping` (`User` vs. `Admin`) | `State/Auth Edge` (Đổi từ `role="user"` sang `role="admin"` tại điểm biên `shipping`) | Admin gửi yêu cầu thao tác trên đơn đang ở `current_status = "shipping"`:<br>1) Chuyển `shipping -> delivered`<br>2) Thử hủy `shipping -> canceled` | 1) `shipping -> delivered`: HTTP 200 OK.<br>2) `shipping -> canceled`: `(Proposed: Xác minh SUT xem Admin được phép hủy theo câu "chỉ Admin mới có thể thao tác" hay bị chặn theo sơ đồ ASCII)`. |
| **BVA-FR10-05** | Ranh giới Trạng thái Kết thúc `delivered` (Active -> Terminal State) | `max - 1` (Bước chuyển hợp lệ cuối cùng trước khi khóa đơn) | Admin chuyển đơn từ trạng thái kế cuối `current_status = "shipping"` sang `"delivered"` | HTTP 200 OK; đơn hàng chạm trạng thái kết thúc `"delivered"`. |
| **BVA-FR10-06** | Ranh giới Trạng thái Kết thúc `delivered` (Active -> Terminal State) | `max + 1` (Thao tác vượt quá trạng thái kết thúc `delivered`) | Ngay sau khi đơn đạt `current_status = "delivered"`, Admin/User gửi yêu cầu chuyển sang `"canceled"` (hoặc lùi về `"shipping"`) | HTTP 400 Bad Request; hệ thống chặn hoàn toàn mọi chuyển đổi từ trạng thái kết thúc `"delivered"`. |
| **BVA-FR10-07** | Ranh giới Trạng thái Kết thúc `canceled` (Active -> Terminal State) | `max + 1` (Thao tác vượt quá trạng thái kết thúc `canceled`) | Ngay sau khi đơn chuyển sang `current_status = "canceled"`, Admin gửi yêu cầu mở lại đơn sang `"confirmed"` hoặc `"pending"` | HTTP 400 Bad Request; hệ thống chặn hoàn toàn mọi chuyển đổi từ trạng thái kết thúc `"canceled"`. |
| **BVA-FR10-08** | Ranh giới Bước nhảy trong Chuỗi tiến (`step = 1` vs `step = 2`) | `State/Auth Edge` (Chuyển đúng 1 bước kế tiếp `step = 1` vs Nhảy cóc 2 bước `step = 2`) | Từ `current_status = "pending"`, Admin gọi chuyển sang `"shipping"` (bỏ qua 1 bước trung gian `"confirmed"`) | HTTP 400 Bad Request; từ chối chuyển đổi nhảy cóc; yêu cầu phải qua `"confirmed"` trước. |
| **BVA-FR10-09** | Ranh giới Hướng chuyển trạng thái (`step = +1` Tiến vs `step = 0` Lặp vs `step = -1` Lùi) | `State/Auth Edge` (Tại trạng thái `"confirmed"`, thử `step = 0` và `step = -1`) | Từ `current_status = "confirmed"`, Admin gọi chuyển về `"confirmed"` (`step = 0`) và lùi về `"pending"` (`step = -1`) | HTTP 400 Bad Request cho chuyển lùi `"pending"` `(và kiểm tra hành vi tại điểm biên step = 0 "confirmed -> confirmed")`. |
| **BVA-FR10-10** | Ranh giới Quyền Sở hữu Đơn hàng (Ownership Boundary) | `State/Auth Edge` (`order.user_id == token.user_id` vs `order.user_id != token.user_id`) | Đơn hàng ở trạng thái hợp lệ `"pending"` của User B (`user_id = 2`), nhưng gọi API hủy bằng Token của User A (`user_id = 1`) | HTTP 403 Forbidden (hoặc 404 Not Found); chặn truy cập chéo giữa 2 User ở ngay ranh giới ID sở hữu. |
| **BVA-FR10-11** | Ranh giới Phân quyền Chuyển trạng thái tiến (`role="user"` vs `role="admin"`) | `State/Auth Edge` (Chuyển từ User thường sang Admin trên cùng hành động `pending -> confirmed`) | Gửi yêu cầu chuyển `pending -> confirmed` với Token `role = "user"` so với Token `role = "admin"` | Với `role = "user"`: HTTP 403 Forbidden.<br>Với `role = "admin"`: HTTP 200 OK. |
| **BVA-FR10-12** | Ranh giới Ghi nhận Doanh thu Dashboard theo Trạng thái (FR-10 x FR-13) | `State/Auth Edge` (Ngay trước `delivered` tại `"shipping"` vs Ngay tại `"delivered"` vs Tại `"canceled"`) | Kiểm tra Tổng doanh thu trên `/api/admin/dashboard` khi đơn hàng (giá trị `X ₫`) ở `"shipping"`, sau đó chuyển sang `"delivered"` | Khi ở `"shipping"`: Doanh thu chưa cộng `X ₫`.<br>Ngay khi chạm `"delivered"`: Doanh thu tăng đúng `+X ₫`. |
| **BVA-FR10-13** | Ranh giới Số của `order_id` (`[1 .. max_existing_id]`) | `min - 1` (`order_id = 0`) | Gửi yêu cầu cập nhật trạng thái với `order_id = 0` | HTTP 400 Bad Request hoặc 404 Not Found. |
| **BVA-FR10-14** | Ranh giới Số của `order_id` (`[1 .. max_existing_id]`) | `min` (`order_id = 1`) | Gửi yêu cầu hợp lệ trên đơn hàng đầu tiên `order_id = 1` | HTTP 200 OK (nếu đơn `1` ở trạng thái cho phép chuyển tiếp). |
| **BVA-FR10-15** | Ranh giới Số của `order_id` (`[1 .. max_existing_id]`) | `max` (`order_id = max_existing_id`) | Tạo đơn hàng mới nhất (`max_id`) và thực hiện chuyển trạng thái hợp lệ ngay trên đơn đó | HTTP 200 OK. |
| **BVA-FR10-16** | Ranh giới Số của `order_id` (`[1 .. max_existing_id]`) | `max + 1` (`order_id = max_existing_id + 1`) | Gửi yêu cầu chuyển trạng thái cho `order_id = max_id + 1` (vừa vượt qua ID lớn nhất trong CSDL) | HTTP 404 Not Found. |
| **BVA-FR10-17** | Ranh giới Độ dài chuỗi `status` | `min - 1` (Độ dài `0` ký tự - Chuỗi rỗng `""`) | Gửi payload `{ "status": "" }` | HTTP 400 Bad Request. |


---

## Step 4: Test Case Specification

### 4.1. Chiến lược Tổ hợp & Bao phủ (Coverage Strategy)

Bộ Test Case dưới đây kết hợp toàn bộ 24 phân vùng tương đương (`EP-FR10-01` đến `EP-FR10-24`) và 17 điểm biên (`BVA-FR10-01` đến `BVA-FR10-17`) theo nguyên tắc:
- **Strong Robust Coverage** cho ma trận tương tác trọng yếu `(Current Status x Target Status x Actor Role/Ownership)`: Bao phủ đầy đủ luồng tiến chuẩn của Admin, luồng hủy đơn hợp lệ của User/Admin, các nhánh nhảy cóc (skip-step), đi lùi (backward), lặp (self-loop), khóa trạng thái cuối (`delivered`, `canceled`), và điểm biên tranh chấp quyền hủy tại `shipping`.
- **Weak Normal / Single-Fault Robustness** cho các kiểm thử định dạng đầu vào (`status` sai miền giá trị/kiểu dữ liệu, `order_id` ở các mốc biên số học, SQLi/XSS) nhằm tránh bùng nổ tổ hợp dư thừa.

---

### 4.2. Bảng Đặc tả Test Case (Test Case Specification Table)

| TC ID | Title / Objective | Technique | Traceability | Preconditions | Test Steps & Input Data | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-FR10-001** | Admin xác nhận đơn hàng mới (`pending -> confirmed`) | EP + BVA | `EP-FR10-01`, `BVA-FR10-11`, `BVA-FR10-15` | 1. Đã đăng nhập Admin (`admin@eshop.com`).<br>2. Có đơn hàng mới tạo `order_id = N` đang ở trạng thái `pending`. | 1. Gửi request cập nhật trạng thái đơn `N` với Admin Token.<br>2. Payload: `{ "status": "confirmed" }`.<br>3. Truy vấn lại thông tin đơn hàng `N`. | HTTP 200 OK; trạng thái đơn hàng `N` trong CSDL chuyển sang `"confirmed"`. | HTTP 200 OK; trạng thái đơn hàng cập nhật thành `"confirmed"`. | **PASS** |
| **TC-FR10-002** | Admin chuyển đơn hàng đã xác nhận sang đang giao (`confirmed -> shipping`) | EP | `EP-FR10-02` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở trạng thái `confirmed`. | 1. Gửi request cập nhật trạng thái đơn `N` với Admin Token.<br>2. Payload: `{ "status": "shipping" }`.<br>3. Truy vấn lại thông tin đơn hàng `N`. | HTTP 200 OK; trạng thái đơn hàng `N` cập nhật thành `"shipping"`. | HTTP 200 OK; trạng thái đơn hàng cập nhật thành `"shipping"`. | **PASS** |
| **TC-FR10-003** | Admin hoàn tất đơn hàng đang giao (`shipping -> delivered`) và kiểm tra ghi nhận doanh thu Dashboard | EP + BVA | `EP-FR10-03`, `BVA-FR10-04`, `BVA-FR10-05`, `BVA-FR10-12` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` (tổng tiền `300,000 ₫`) đang ở trạng thái `shipping`.<br>3. Ghi nhận doanh thu Dashboard trước khi chuyển là `R_before`. | 1. Kiểm tra doanh thu Dashboard khi đơn đang ở `shipping` (`R_before`).<br>2. Gửi request với Admin Token chuyển đơn `N` sang `{ "status": "delivered" }`.<br>3. Kiểm tra lại doanh thu Dashboard (`R_after`). | 1. HTTP 200 OK; trạng thái đơn `N` chuyển thành `"delivered"`.<br>2. `R_after = R_before + 300,000` (chỉ cộng doanh thu khi đạt `delivered`). | API trả HTTP 200 (`status = "delivered"`), nhưng Dashboard Admin cộng `+600,000 ₫` (nhân đôi `o.total_amount * 2` tại `frontend-admin/src/App.jsx` dòng 218). | **FAIL** |
| **TC-FR10-004** | User (chủ đơn hàng) tự hủy đơn hàng ở trạng thái khởi tạo (`pending -> canceled`) | EP + BVA | `EP-FR10-05`, `BVA-FR10-01` | 1. Đã đăng nhập User (`test@eshop.com`).<br>2. Đơn hàng `order_id = N` của chính User đó đang ở trạng thái `pending`. | 1. Gửi request hủy đơn `N` với User Token (`PUT /api/orders/:id/cancel`).<br>2. Kiểm tra trạng thái đơn `N` và doanh thu Dashboard. | HTTP 200 OK; trạng thái đơn `N` chuyển sang `"canceled"`; không cộng vào doanh thu Dashboard. | HTTP 200 OK; trạng thái đơn `N` chuyển sang `"canceled"`. | **PASS** |
| **TC-FR10-005** | User (chủ đơn hàng) tự hủy đơn hàng tại điểm biên hợp lệ cuối cùng (`confirmed -> canceled`) | EP + BVA | `EP-FR10-06`, `BVA-FR10-02` | 1. Đã đăng nhập User (`test@eshop.com`).<br>2. Đơn hàng `order_id = N` của User đã được Admin chuyển sang `confirmed`. | 1. Gửi request hủy đơn `N` với User Token (`PUT /api/orders/:id/cancel`).<br>2. Truy vấn lại trạng thái đơn `N`. | HTTP 200 OK; trạng thái đơn `N` chuyển sang `"canceled"`. | HTTP 200 OK; trạng thái đơn `N` chuyển sang `"canceled"`. | **PASS** |
| **TC-FR10-006** | Admin hủy đơn hàng khi đơn đang ở `pending` và `confirmed` | EP | `EP-FR10-04` | 1. Đã đăng nhập Admin.<br>2. Có 2 đơn hàng: `N1` (`pending`) và `N2` (`confirmed`). | 1. Admin gửi request chuyển `N1` sang `{ "status": "canceled" }`.<br>2. Admin gửi request chuyển `N2` sang `{ "status": "canceled" }`. | Cả 2 request đều trả về HTTP 200 OK; trạng thái của `N1` và `N2` đều cập nhật thành `"canceled"`. | Cả 2 request trả về HTTP 200 OK; trạng thái `N1` và `N2` đều là `"canceled"`. | **PASS** |
| **TC-FR10-007** | Chặn User tự hủy đơn hàng ngay khi đơn vừa chạm biên `shipping` (`shipping -> canceled`) | EP + BVA | `EP-FR10-12`, `BVA-FR10-03` | 1. Đã đăng nhập User (chủ đơn hàng).<br>2. Đơn hàng `order_id = N` đang ở trạng thái `shipping`. | 1. Gửi request hủy đơn `N` bằng User Token (`PUT /api/orders/:id/cancel`).<br>2. Truy vấn lại trạng thái đơn `N`. | HTTP 400 Bad Request (hoặc 403 Forbidden); trả về thông báo lỗi không cho phép User hủy đơn khi đang giao hàng; đơn `N` giữ nguyên `"shipping"`. | Backend trả về **HTTP 200 OK** (`{"message":"Order canceled successfully"}`) và đổi trạng thái đơn từ `"shipping"` sang `"canceled"` (lỗi logic dòng 329 `server.js`). | **FAIL** |
| **TC-FR10-008** | Xác minh hành vi khi Admin hủy đơn hàng đang ở trạng thái `shipping` (`shipping -> canceled`) | EP + BVA | `EP-FR10-13`, `BVA-FR10-04` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở trạng thái `shipping`. | 1. Gửi request với Admin Token chuyển đơn `N` sang `{ "status": "canceled" }`.<br>2. Ghi nhận HTTP Status và trạng thái đơn `N`. | `(Proposed Verification)`: Xác minh SUT tuân theo sơ đồ ASCII (HTTP 400 Bad Request - cấm hủy từ `shipping`) hay tuân theo câu văn mô tả *"Khi đơn ở shipping, User không được tự hủy - chỉ Admin mới có thể thao tác"* (HTTP 200 OK). | HTTP 400 Bad Request (`Invalid state transition from shipping to canceled`); đơn giữ nguyên `"shipping"` theo đúng sơ đồ ASCII. | **PASS** |
| **TC-FR10-009** | Chặn chuyển trạng thái nhảy cóc từ `pending` bỏ qua `confirmed` (`pending -> shipping` & `pending -> delivered`) | EP + BVA | `EP-FR10-07`, `BVA-FR10-08` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở trạng thái `pending`. | 1. Gửi request với Admin Token chuyển đơn `N` sang `{ "status": "shipping" }`.<br>2. Gửi tiếp request chuyển đơn `N` sang `{ "status": "delivered" }`. | Cả 2 request đều bị từ chối với HTTP 400 Bad Request; có thông báo lỗi phù hợp; trạng thái đơn `N` vẫn là `"pending"`. | Cả 2 request trả về HTTP 400 Bad Request; trạng thái đơn giữ nguyên `"pending"`. | **PASS** |
| **TC-FR10-010** | Chặn chuyển trạng thái nhảy cóc từ `confirmed` thẳng sang `delivered` (`confirmed -> delivered`) | EP | `EP-FR10-07` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở trạng thái `confirmed`. | 1. Gửi request với Admin Token chuyển đơn `N` sang `{ "status": "delivered" }`. | HTTP 400 Bad Request; từ chối bỏ qua bước `"shipping"`; trạng thái đơn `N` giữ nguyên `"confirmed"`. | HTTP 400 Bad Request; trạng thái đơn giữ nguyên `"confirmed"`. | **PASS** |
| **TC-FR10-011** | Chặn chuyển lùi trạng thái từ `confirmed` về `pending` (`confirmed -> pending`) | EP + BVA | `EP-FR10-08`, `BVA-FR10-09` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở trạng thái `confirmed`. | 1. Gửi request với Admin Token chuyển đơn `N` lùi về `{ "status": "pending" }`. | HTTP 400 Bad Request; từ chối chuyển lùi trạng thái; đơn `N` giữ nguyên `"confirmed"`. | HTTP 400 Bad Request; trạng thái đơn giữ nguyên `"confirmed"`. | **PASS** |
| **TC-FR10-012** | Chặn chuyển lùi trạng thái từ `shipping` về `confirmed` hoặc `pending` | EP | `EP-FR10-08` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở trạng thái `shipping`. | 1. Gửi request với Admin Token chuyển đơn `N` về `{ "status": "confirmed" }`.<br>2. Gửi request chuyển đơn `N` về `{ "status": "pending" }`. | Cả 2 request trả về HTTP 400 Bad Request; đơn `N` giữ nguyên trạng thái `"shipping"`. | Cả 2 request trả về HTTP 400 Bad Request; trạng thái đơn giữ nguyên `"shipping"`. | **PASS** |
| **TC-FR10-013** | Chặn mọi chuyển đổi từ trạng thái kết thúc `delivered` (`delivered -> canceled / shipping / confirmed / pending`) | EP + BVA | `EP-FR10-09`, `BVA-FR10-06` | 1. Đã đăng nhập Admin & User.<br>2. Đơn hàng `order_id = N` đã ở trạng thái kết thúc `delivered`. | 1. Admin thử chuyển đơn `N` sang `"canceled"`, `"shipping"`, `"confirmed"`, `"pending"`.<br>2. User thử gọi hủy đơn `N` sang `"canceled"`. | Tất cả các request đều trả về HTTP 400 Bad Request; trạng thái kết thúc `"delivered"` bị khóa hoàn toàn, không thể thay đổi. | Tất cả 5 request đều trả về HTTP 400 Bad Request; trạng thái giữ nguyên `"delivered"`. | **PASS** |
| **TC-FR10-014** | Chặn mọi chuyển đổi từ trạng thái kết thúc `canceled` (`canceled -> pending / confirmed / shipping / delivered`) | EP + BVA | `EP-FR10-10`, `BVA-FR10-07` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đã ở trạng thái kết thúc `canceled`. | 1. Admin lần lượt gửi request chuyển đơn `N` sang `"pending"`, `"confirmed"`, `"shipping"`, `"delivered"`. | Tất cả các request đều trả về HTTP 400 Bad Request; đơn đã hủy không thể khôi phục hay giao tiếp; giữ nguyên `"canceled"`. | Chuyển `canceled -> delivered` trả về **HTTP 200 OK** và đổi trạng thái đơn đã hủy thành `"delivered"` (lỗi dòng 550 `server.js` & nút "Đánh dấu Đã giao" trên Web Admin). | **FAIL** |
| **TC-FR10-015** | Kiểm tra chuyển trạng thái lặp về chính trạng thái hiện tại (`Self-loop: confirmed -> confirmed`) | EP + BVA | `EP-FR10-11`, `BVA-FR10-09` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở `confirmed`. | 1. Gửi request chuyển đơn `N` sang `{ "status": "confirmed" }`. | HTTP 400 Bad Request báo trạng thái không thay đổi/không hợp lệ `(Proposed: Kiểm tra xem SUT trả về 400 hay cho qua 200 OK)`. | HTTP 400 Bad Request (`Invalid state transition from confirmed to confirmed`). | **PASS** |
| **TC-FR10-016** | Từ chối giá trị `status` nằm ngoài danh mục 5 trạng thái quy định | EP | `EP-FR10-14` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở `pending`. | 1. Gửi request cập nhật đơn `N` với `{ "status": "processing" }` và `{ "status": "refunded" }`. | HTTP 400 Bad Request; không chấp nhận trạng thái ngoài tập hợp; đơn `N` giữ nguyên `"pending"`. | Cả 2 giá trị trả về HTTP 400 Bad Request; đơn giữ nguyên `"pending"`. | **PASS** |
| **TC-FR10-017** | Từ chối giá trị `status` sai định dạng chữ hoa/thường hoặc thừa khoảng trắng | EP | `EP-FR10-15` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở `pending`. | 1. Gửi request với `{ "status": "CONFIRMED" }`.<br>2. Gửi request với `{ "status": " confirmed " }`. | HTTP 400 Bad Request; từ chối chuỗi không khớp chính xác định dạng chuẩn. | Cả 2 giá trị trả về HTTP 400 Bad Request; đơn giữ nguyên `"pending"`. | **PASS** |
| **TC-FR10-018** | Từ chối khi trường `status` là chuỗi rỗng, `null`, hoặc bị khuyết trong Body | EP + BVA | `EP-FR10-16`, `BVA-FR10-17` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở `pending`. | 1. Gửi request với `{ "status": "" }`.<br>2. Gửi request với `{ "status": null }`.<br>3. Gửi request với body rỗng `{}`. | Cả 3 trường hợp đều trả về HTTP 400 Bad Request; thông báo lỗi thiếu trạng thái hợp lệ. | Cả 3 trường hợp trả về HTTP 400 Bad Request; đơn giữ nguyên `"pending"`. | **PASS** |
| **TC-FR10-019** | Từ chối khi trường `status` sai kiểu dữ liệu (Number, Array, Object, Boolean) | EP | `EP-FR10-17` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở `pending`. | 1. Gửi request với `{ "status": 123 }`.<br>2. Gửi request với `{ "status": ["confirmed"] }`.<br>3. Gửi request với `{ "status": true }`. | HTTP 400 Bad Request; hệ thống bắt lỗi kiểu dữ liệu an toàn, không văng lỗi 500 Internal Server Error. | Cả 3 trường hợp trả về HTTP 400 Bad Request an toàn. | **PASS** |
| **TC-FR10-020** | Kiểm tra các điểm biên của `order_id` (`0`, `-1`, `"abc"`, `1`, `max_id + 1`) | EP + BVA | `EP-FR10-18`, `EP-FR10-19`, `BVA-FR10-13`, `BVA-FR10-14`, `BVA-FR10-16` | 1. Đã đăng nhập Admin.<br>2. Biết ID đơn hàng lớn nhất hiện tại là `max_id`. | 1. Gọi API cập nhật trạng thái với `order_id = 0`, `-1`, `"abc"`.<br>2. Gọi API với `order_id = max_id + 1` (và `999999`).<br>3. Gọi API hợp lệ trên `order_id = 1`. | 1. `0`, `-1`, `"abc"`: HTTP 400 hoặc 404.<br>2. `max_id + 1`, `999999`: HTTP 404 Not Found.<br>3. `order_id = 1`: Xử lý đúng theo trạng thái hiện tại của đơn số 1. | Tất cả các ID không tồn tại/ngoài biên đều trả về HTTP 404 Not Found an toàn. | **PASS** |
| **TC-FR10-021** | Bảo mật Xác thực: Chặn cập nhật/hủy đơn hàng khi không có Token hoặc Token không hợp lệ | EP | `EP-FR10-20` | Đơn hàng `order_id = N` đang ở trạng thái `pending`. | 1. Gửi request chuyển trạng thái/hủy đơn `N` không kèm header `Authorization`.<br>2. Gửi request kèm `Authorization: Bearer fake.token.123`. | Cả 2 trường hợp đều bị chặn với HTTP 401/403 (SEC-02). | Không có Token trả về HTTP 401; Token sai trả về HTTP 403; đơn giữ nguyên `"pending"`. | **PASS** |
| **TC-FR10-022** | Bảo mật Phân quyền: Chặn tài khoản User thường gọi API chuyển trạng thái tiến của Admin | EP + BVA | `EP-FR10-21`, `BVA-FR10-11` | 1. Đã đăng nhập User thường (`test@eshop.com`, `role = "user"`).<br>2. Đơn hàng `order_id = N` đang ở `pending`. | 1. Dùng User Token gọi endpoint cập nhật trạng thái đơn `N` (`PUT /api/admin/orders/:id/status`) sang `"confirmed"`. | HTTP 403 Forbidden; từ chối vì tài khoản không có `role = "admin"` (FR-12, SEC-03); trạng thái đơn giữ nguyên `"pending"`. | Backend trả về **HTTP 200 OK** và cho phép User thường tự chuyển trạng thái đơn sang `"confirmed"` (thiếu kiểm tra `req.user.role === 'admin'` tại dòng 525 `server.js`). | **FAIL** |
| **TC-FR10-023** | Bảo mật IDOR: Chặn User A hủy đơn hàng thuộc sở hữu của User B | EP + BVA | `EP-FR10-22`, `BVA-FR10-10` | 1. Có 2 tài khoản User A và User B.<br>2. Đơn hàng `order_id = N_B` do User B tạo đang ở trạng thái `pending`. | 1. Sử dụng JWT Token của User A để gửi request hủy đơn hàng `N_B` qua `/api/orders/:id/cancel` và `/api/admin/orders/:id/status`.<br>2. Kiểm tra trạng thái đơn `N_B`. | HTTP 403 Forbidden (hoặc 404 Not Found) trên mọi endpoint; User A không thể hủy đơn của User B; đơn `N_B` vẫn giữ nguyên `"pending"`. | `/api/orders/:id/cancel` chặn đúng (404), nhưng User A gọi `/api/admin/orders/:id/status` với `{"status":"canceled"}` thành công (**HTTP 200 OK**) và hủy được đơn của User B! | **FAIL** |
| **TC-FR10-024** | Bảo mật Injection: Chặn SQL Injection và XSS payload trong `order_id` và `status` | EP | `EP-FR10-23` | 1. Đã đăng nhập Admin.<br>2. Đơn hàng `order_id = N` đang ở `pending`. | 1. Gửi `{ "status": "' OR '1'='1" }` và `{ "status": "confirmed'; DROP TABLE orders;--" }`.<br>2. Gửi `{ "status": "<script>alert('xss')</script>" }`. | HTTP 400 Bad Request; CSDL nguyên vẹn, không bị SQLi (SEC-05); không lưu chuỗi chứa thẻ `<script>` vào trạng thái đơn hàng (SEC-04). | Tất cả SQLi và XSS payload trong `status` bị từ chối với HTTP 400 Bad Request; CSDL an toàn. | **PASS** |
| **TC-FR10-025** | Kiểm tra Giao diện (GUI Web User, Web Admin, Mobile): Nhãn tiếng Việt, màu sắc trạng thái và ẩn/khóa nút Hủy | EP + BVA | `EP-FR10-24`, `BVA-FR10-01`, `BVA-FR10-02`, `BVA-FR10-03` | Có các đơn hàng ở đủ 5 trạng thái: `pending`, `confirmed`, `shipping`, `delivered`, `canceled`. | 1. Mở trang Lịch sử đơn hàng (Web User `:5173` & Mobile) và Quản lý đơn hàng (Web Admin `:5174`).<br>2. Quan sát nhãn văn bản, màu sắc badge của 5 trạng thái.<br>3. Quan sát màu sắc nút "Hủy đơn" và trạng thái hiển thị của nút ở từng trạng thái đơn. | 1. Cả 5 trạng thái được dịch sang tiếng Việt rõ ràng và có màu sắc phân biệt (FR-11, FR-21).<br>2. Nút Hủy đơn có màu đỏ (FR-21), chỉ hiển thị/cho phép bấm ở `pending` và `confirmed`.<br>3. Khi đơn ở `shipping`, `delivered`, `canceled`, giao diện User/Mobile không cho phép bấm hủy (FR-10, FR-20). | 1. Web User (`Profile.jsx` dòng 200) vẫn hiện nút "Hủy đơn" khi đơn đang `shipping`.<br>2. Web Admin (`App.jsx` dòng 825, 845) nút "Hủy" dùng màu xám (`bg-gray-400`) thay vì đỏ, và hiện nút "Đánh dấu Đã giao" cho đơn đã `canceled` (dòng 862).<br>3. Mobile (`App.js` dòng 960) không phân biệt màu sắc trạng thái. | **FAIL** |

---

## Step 5: Automated Test Execution Script & Reporting Engine

### 5.1. Kiến trúc Script Kiểm thử Tự động & Lệnh Thực thi

Kịch bản kiểm thử tự động đã được xây dựng tại [test_fr10.js](test_fr10.js), ánh xạ 1:1 với 25 Test Cases từ `TC-FR10-001` đến `TC-FR10-025`:
- **Tự động khởi tạo dữ liệu & dọn dẹp (Self-cleaning)**: Script tự động tạo đơn hàng ở từng trạng thái mục tiêu (`pending`, `confirmed`, `shipping`, `delivered`, `canceled`), thực thi kiểm thử API + đối chiếu DOM/Code trên cả 3 phân hệ (`frontend-web`, `frontend-admin`, `frontend-mobile`), sau đó tự động xóa toàn bộ các đơn hàng/user tạm để bảo toàn trạng thái gốc của CSDL SQLite.
- **Lệnh chạy kiểm thử**:
  ```bash
  node test-design/FR10/test_fr10.js
  ```
- **Tệp kết quả xuất ra**:
  - Dữ liệu JSON chi tiết: [results_FR10.json](results_FR10.json)
  - Báo cáo Markdown: [REPORT_FR10.md](REPORT_FR10.md)

### 5.2. Tóm tắt Kết quả Thực thi trên SUT

- **Tổng số Test Case**: `25`
- **PASSED**: `19`
- **FAILED**: `6` (`TC-FR10-003`, `TC-FR10-007`, `TC-FR10-014`, `TC-FR10-022`, `TC-FR10-023`, `TC-FR10-025`)
- **Pass Rate**: **76.00%**
- **6 lỗi nghiêm trọng phát hiện được trên SUT**:
  1. **BUG-FR10-01 (`TC-FR10-003` - High)**: Khi đơn hàng chuyển sang trạng thái kết thúc `delivered`, Dashboard Admin (`frontend-admin/src/App.jsx` dòng 218) tính tổng doanh thu bị nhân đôi (`o.total_amount * 2`).
  2. **BUG-FR10-02 (`TC-FR10-007` - High)**: User vẫn tự hủy được đơn hàng khi đơn đã ở trạng thái `shipping` (`backend/server.js` dòng 329 chỉ chặn `delivered` và `canceled`; đồng thời `frontend-web/src/pages/Profile.jsx` dòng 200 vẫn hiển thị nút "Hủy đơn" khi `shipping`).
  3. **BUG-FR10-03 (`TC-FR10-014` - Critical)**: Trạng thái kết thúc `canceled` không bị khóa — Backend (`backend/server.js` dòng 550) cho phép chuyển `canceled -> delivered` (`HTTP 200 OK`) và Web Admin (`frontend-admin/src/App.jsx` dòng 862-869) hiển thị nút `"Đánh dấu Đã giao"` trên đơn đã hủy.
  4. **BUG-FR10-04 (`TC-FR10-022` - Critical)**: Lỗ hổng phân quyền nghiêm trọng (Broken Access Control - vi phạm `FR-12` & `SEC-03`) — API `PUT /api/admin/orders/:id/status` (`backend/server.js` dòng 525) chỉ kiểm tra `authenticateToken` mà không kiểm tra `req.user.role === 'admin'`, cho phép User thường tự ý duyệt và chuyển trạng thái đơn hàng.
  5. **BUG-FR10-05 (`TC-FR10-023` - High)**: Lỗ hổng IDOR chéo người dùng — User A có thể gọi `PUT /api/admin/orders/:id/status` với `{"status": "canceled"}` để hủy đơn hàng của User B (và `GET /api/orders/:id` không yêu cầu xác thực).
  6. **BUG-FR10-06 (`TC-FR10-025` - Medium)**: Lỗi giao diện trên cả 3 nền tảng — Web User hiện nút Hủy khi đang `shipping`; Web Admin dùng màu xám (`bg-gray-400`) cho nút Hủy thay vì màu đỏ (vi phạm `FR-21`) và hiện nút mở lại đơn đã hủy; Mobile App (`frontend-mobile/App.js` dòng 960) không phân biệt màu sắc cho 5 trạng thái (vi phạm `FR-11`).