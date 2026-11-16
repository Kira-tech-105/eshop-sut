# Đánh Giá Khả Năng Sử Dụng Hệ Thống (Usability Evaluation)

## 1. Phạm Vi Luồng Kiểm Thử End-to-End (E2E Flow)
Luồng nghiệp vụ trọng tâm được đánh giá bao gồm chuỗi chức năng liên hoàn:
> **Đăng nhập (FR-02)** $\rightarrow$ **Tìm kiếm sản phẩm (FR-05)** $\rightarrow$ **Áp dụng mã giảm giá (FR-09)** $\rightarrow$ **Thanh toán (FR-08)** $\rightarrow$ **Xem / Quản lý trạng thái đơn hàng (FR-10)**

---

## 2. Kịch Bản Nhiệm Vụ Hướng Mục Tiêu (Goal-Oriented Task Scenario)

> **Lưu ý dành cho Điều phối viên (Moderator):** Chỉ cung cấp bối cảnh, mục tiêu và dữ liệu đầu vào bên dưới cho người tham gia. **Không** hướng dẫn từng bước, **không** chỉ vị trí nút bấm, thanh tìm kiếm hay đường dẫn menu trên màn hình.

### Phiếu Giao Nhiệm Vụ Cho Người Tham Gia (Participant Brief)
* **Bối cảnh:** Bạn là khách hàng đã có tài khoản trên cửa hàng trực tuyến **EShop** và đang có sẵn một mã ưu đãi giảm giá. Hôm nay bạn muốn mua một món đồ công nghệ trên hệ thống, nhưng ngay sau khi đặt hàng xong, bạn phát hiện mình cần kiểm tra lại tình trạng đơn hàng vừa đặt và đổi ý muốn hủy đơn hàng đó.
* **Thông tin cung cấp sẵn:**
  * **Tài khoản khách hàng:** `test@eshop.com` | **Mật khẩu:** `Test1234!`
  * **Sản phẩm cần tìm mua:** Một sản phẩm thuộc dòng **iPhone** hoặc **Laptop** (đảm bảo tổng giá trị đơn hàng từ `300,000 ₫` trở lên).
  * **Mã ưu đãi hiện có:** `SAVE10` (giảm 10% cho đơn từ `300,000 ₫`).
* **Mục tiêu cần hoàn thành:**
  Hãy sử dụng tài khoản được cấp để truy cập vào EShop, tìm sản phẩm phù hợp và hoàn tất việc đặt mua sản phẩm đó với mức giá đã được giảm từ mã ưu đãi `SAVE10`. Ngay sau khi đặt hàng thành công, hãy tìm xem đơn hàng vừa tạo đang ở trạng thái nào trong hệ thống và thực hiện thao tác hủy đơn hàng đó.

---

## 3. Bộ 10 Câu Hỏi Đánh Giá Trải Nghiệm Hệ Thống Theo Thang Đo SUS (System Usability Scale)

**Hướng dẫn trả lời:** Dựa trên trải nghiệm thực tế của bạn khi thực hiện nhiệm vụ từ lúc đăng nhập, tìm kiếm sản phẩm, áp dụng mã giảm giá, thanh toán cho đến khi xem và quản lý đơn hàng trên **EShop**, vui lòng đánh dấu mức độ đồng ý của bạn cho từng nhận định dưới đây theo thang điểm từ **1 đến 5**:
* **1:** Hoàn toàn không đồng ý *(Strongly Disagree)*
* **2:** Không đồng ý *(Disagree)*
* **3:** Trung lập / Phân vân *(Neutral)*
* **4:** Đồng ý *(Agree)*
* **5:** Hoàn toàn đồng ý *(Strongly Agree)*

| STT | Phân loại | Nội dung câu hỏi đánh giá (SUS Item) | 1 | 2 | 3 | 4 | 5 |
| :-: | :-: | :--- | :-: | :-: | :-: | :-: | :-: |
| **SUS-01** | Tích cực *(Odd)* | Tôi nghĩ rằng mình sẽ muốn sử dụng hệ thống EShop này thường xuyên để tìm kiếm, áp dụng ưu đãi và mua sắm trực tuyến. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **SUS-02** | Tiêu cực *(Even)* | Tôi cảm thấy luồng mua hàng (từ lúc tìm kiếm, nhập mã giảm giá đến lúc thanh toán và quản lý đơn hàng) phức tạp một cách không cần thiết. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **SUS-03** | Tích cực *(Odd)* | Tôi thấy hệ thống EShop dễ sử dụng trong suốt quá trình thực hiện nhiệm vụ đặt hàng và theo dõi đơn hàng. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **SUS-04** | Tiêu cực *(Even)* | Tôi nghĩ rằng mình sẽ cần sự hỗ trợ của người có chuyên môn kỹ thuật để có thể hoàn tất trọn vẹn quy trình mua sắm và hủy đơn trên hệ thống này. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **SUS-05** | Tích cực *(Odd)* | Tôi nhận thấy các chức năng trong luồng nghiệp vụ (Đăng nhập, Tìm kiếm, Giỏ hàng, Mã giảm giá, Thanh toán và Lịch sử đơn hàng) được tích hợp và kết nối với nhau rất chặt chẽ, hợp lý. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **SUS-06** | Tiêu cực *(Even)* | Tôi thấy có quá nhiều điểm thiếu nhất quán về giao diện, ngôn ngữ hoặc cách phản hồi trạng thái khi chuyển qua lại giữa các màn hình trong hệ thống. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **SUS-07** | Tích cực *(Odd)* | Tôi hình dung rằng hầu hết mọi người đều có thể học cách sử dụng hệ thống EShop để tìm sản phẩm, áp mã giảm giá và quản lý đơn hàng một cách rất nhanh chóng. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **SUS-08** | Tiêu cực *(Even)* | Tôi cảm thấy các thao tác trên hệ thống này rườm rà, gây lúng túng hoặc bất tiện khi sử dụng. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **SUS-09** | Tích cực *(Odd)* | Tôi cảm thấy rất tự tin khi tự mình thực hiện các thao tác áp dụng mã giảm giá, xác nhận thanh toán và kiểm tra/hủy đơn hàng trên hệ thống. | ☐ | ☐ | ☐ | ☐ | ☐ |
| **SUS-10** | Tiêu cực *(Even)* | Tôi đã phải mất nhiều thời gian làm quen và tìm hiểu xem các nút chức năng nằm ở đâu trước khi có thể hoàn thành nhiệm vụ được giao. | ☐ | ☐ | ☐ | ☐ | ☐ |

### Công thức quy đổi điểm SUS (Dành cho người đánh giá)
* Với các câu lẻ (**SUS-01, 03, 05, 07, 09**): Điểm quy đổi = $\text{Điểm người dùng chọn} - 1$.
* Với các câu chẵn (**SUS-02, 04, 06, 08, 10**): Điểm quy đổi = $5 - \text{Điểm người dùng chọn}$.
* **Tổng điểm SUS (thang 100):**
  $$\text{SUS Score} = \left( \sum_{\text{Lẻ}} (X_i - 1) + \sum_{\text{Chẵn}} (5 - X_j) \right) \times 2.5$$

---

## 4. Bốn Câu Hỏi Thăm Dò Mở Sau Thử Nghiệm (Post-Test Open-Ended Probing Questions)

Sau khi người tham gia hoàn thành bảng điểm SUS, điều phối viên sử dụng 4 câu hỏi mở dưới đây để khai thác sâu nhận thức và cảm nhận định tính của người dùng theo 4 khía cạnh cốt lõi:

| Mã câu hỏi | Khía cạnh đánh giá | Câu hỏi thăm dò mở (Probing Question) | Mục tiêu khai thác trọng tâm trên luồng E2E |
| :--- | :--- | :--- | :--- |
| **OQ-01** | **Clarity**<br>*(Tính rõ ràng & Dễ hiểu)* | *"Trong suốt quá trình từ lúc tìm kiếm sản phẩm, kiểm tra số tiền được giảm khi áp mã ưu đãi cho đến khi tìm xem lại trạng thái đơn hàng vừa đặt, có thông tin, nhãn hiển thị hay vị trí điều hướng nào khiến bạn thấy khó hiểu hoặc phải dừng lại suy đoán không? Vì sao?"* | Đánh giá độ rõ ràng của phản hồi tìm kiếm (FR-05), cách trình bày công thức/số tiền giảm giá (FR-09), vị trí lối vào Lịch sử đơn hàng tại trang Hồ sơ và ý nghĩa các nhãn trạng thái đơn hàng (FR-10). |
| **OQ-02** | **Error Recovery**<br>*(Khả năng phòng ngừa & Phục hồi lỗi)* | *"Khi bạn nhập thử thông tin (như đăng nhập, nhập mã giảm giá) hoặc khi thực hiện các thao tác quan trọng như Xác nhận thanh toán và Hủy đơn hàng, hệ thống đã cảnh báo, hướng dẫn sửa lỗi hoặc cho phép bạn xác nhận/quay lại như thế nào? Có khoảnh khắc nào bạn sợ mình bấm nhầm mà không thể hoàn tác không?"* | Khai thác trải nghiệm khi gặp lỗi đăng nhập (FR-02), lỗi điều kiện mã giảm giá (FR-09), việc thiếu/có hộp thoại xác nhận trước khi hủy đơn (FR-10) hoặc đường dẫn quay lại giỏ hàng từ bước Checkout (FR-08). |
| **OQ-03** | **Speed**<br>*(Tốc độ & Hiệu quả thao tác)* | *"Bạn đánh giá thế nào về tốc độ phản hồi của hệ thống và số bước cần thực hiện để hoàn tất việc mua hàng có mã giảm giá rồi chuyển sang kiểm tra đơn hàng? Có bước trung gian nào bạn cảm thấy thừa thãi hoặc làm chậm quá trình của bạn không?"* | Đánh giá cảm nhận về độ trễ tải trang, phản hồi sau khi bấm "Thêm vào giỏ", số lần nhấp chuột từ trang chủ $\rightarrow$ giỏ hàng $\rightarrow$ thanh toán $\rightarrow$ hồ sơ đơn hàng, và sự thuận tiện của luồng thao tác. |
| **OQ-04** | **Trust**<br>*(Độ tin cậy & Sự an tâm)* | *"Khi thực hiện bước áp mã giảm giá và xác nhận thanh toán đơn hàng trên EShop, mức độ an tâm và tin tưởng của bạn vào tính chính xác, minh bạch và an toàn của hệ thống là như thế nào? Có chi tiết nào trên màn hình khiến bạn nghi ngờ hoặc thiếu tin tưởng vào tính đúng đắn của giao dịch không?"* | Khai thác trực tiếp cảm nhận về độ tin cậy tại bước Checkout (FR-08/FR-09) — đặc biệt là việc ô "Tổng tiền thanh toán" có thể chỉnh sửa được trên giao diện, cách tính toán số tiền cuối cùng và tính nhất quán của dữ liệu đơn hàng sau khi đặt. |
 