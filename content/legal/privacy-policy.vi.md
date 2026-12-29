# Chính sách bảo mật thông tin

**Ngày hiệu lực:** 2026-12-28  
**Phiên bản:** 2.0  
**Thương hiệu:** {{BRAND_NAME}}  
**Đơn vị pháp nhân:** {{COMPANY_NAME}}

## 1. Tổng quan & Phạm vi áp dụng

**{{BRAND_NAME}}** (do **{{COMPANY_NAME}}** vận hành, sau đây gọi là "chúng tôi" hoặc "Nền tảng") cam kết tôn trọng và bảo vệ quyền riêng tư, dữ liệu cá nhân của khách hàng, đối tác, nhà cung cấp và người dùng hệ thống.

Chính sách bảo mật này áp dụng cho toàn bộ dịch vụ thuộc hệ sinh thái của {{BRAND_NAME}}, bao gồm:
- Không gian quản trị nội bộ (Admin Workspace);
- Cổng Khách hàng (Customer Portal) và Cổng Nhà cung cấp (Supplier Portal);
- Website bán hàng (Storefront), trang nội dung và các API tích hợp liên quan.

Việc thu thập và xử lý dữ liệu cá nhân được thực hiện theo các nguyên tắc minh bạch, đúng mục đích, giới hạn tối thiểu và an toàn thông tin, phù hợp với pháp luật Việt Nam hiện hành (bao gồm **Nghị định 13/2023/NĐ-CP** về Bảo vệ dữ liệu cá nhân) cũng như các chuẩn mực quốc tế về bảo mật dữ liệu và Google OAuth 2.0.

## 2. Thông tin chúng tôi thu thập

### 2.1 Thông tin tài khoản & Xác thực
- **Dữ liệu hồ sơ:** Họ tên, địa chỉ email, số điện thoại, chức danh, vai trò phân quyền (`root`, `admin`, `staff`, `customer` hoặc `supplier`) và mã khách hàng/nhà cung cấp liên kết.
- **Đăng nhập Google (OAuth 2.0 / OIDC):** Khi bạn chọn đăng nhập bằng tài khoản Google, hệ thống chỉ yêu cầu các quyền tối thiểu (`openid`, `email`, `profile`) để xác minh danh tính và đối chiếu với tài khoản hợp lệ đã được cấp phép.
- **Thông tin xác thực cục bộ:** Mật khẩu không bao giờ được lưu dạng văn bản thuần; toàn bộ mật khẩu được băm bằng thuật toán `scrypt` có muối ngẫu nhiên (salted hash) và kiểm tra theo cơ chế so khớp thời gian hằng (constant-time comparison).

### 2.2 Dữ liệu giao dịch, thương mại & vận hành
- Thông tin đặt hàng, báo giá, giỏ hàng, lịch sử mua hàng, chứng từ thanh toán, hóa đơn điện tử VAT (tên công ty, mã số thuế, địa chỉ xuất hóa đơn).
- Thông tin giao nhận và lắp đặt: tên người nhận, số điện thoại, địa chỉ giao hàng, lịch hẹn giao từng phần qua đối tác vận chuyển hoặc đội xe nội bộ.
- Dữ liệu mua hàng và đối soát công nợ đối với nhà cung cấp/đại lý B2B.
- Nội dung yêu cầu tư vấn, liên hệ, phản hồi bảo hành/đổi trả và các tệp đính kèm do bạn chủ động cung cấp.

### 2.3 Tùy chọn giao diện & AI cục bộ trên thiết bị
- Các tùy chọn trải nghiệm (ngôn ngữ `vi`/`en`, chế độ sáng/tối, màu nhấn, bố cục điều hướng, chế độ hiển thị danh sách) được lưu cục bộ trên trình duyệt (`localStorage`).
- Khi người dùng kích hoạt tính năng **AI cục bộ trên trình duyệt (Chrome Built-in AI)**, việc tóm tắt, dịch thuật hoặc gợi ý nội dung được thực thi trực tiếp trên thiết bị và không gửi dữ liệu sang máy chủ bên thứ ba.

### 2.4 Nhật ký kỹ thuật & Bảo mật
- Mã truy vết yêu cầu (`X-Request-Id`), địa chỉ IP và siêu dữ liệu giới hạn tần suất (rate limiting), thông tin trình duyệt/thiết bị ở mức cơ bản.
- Nhật ký kiểm toán (`AuditLog`) ghi nhận các thao tác nhạy cảm (đăng nhập, thay đổi phân quyền, chỉnh sửa dữ liệu, xuất tệp, cấu hình tích hợp) phục vụ giám sát an ninh và đối chiếu trách nhiệm.

## 3. Mục đích sử dụng & Cơ sở pháp lý

Chúng tôi chỉ xử lý dữ liệu cá nhân cho các mục đích hợp pháp và cụ thể sau:
1. **Xác thực & Kiểm soát truy cập:** Định danh người dùng, duy trì phiên đăng nhập an toàn và thực thi phân quyền theo vai trò (RBAC).
2. **Thực hiện giao dịch & Hợp đồng:** Xử lý đơn hàng, báo giá, xuất hóa đơn, thanh toán, điều phối giao hàng/lắp đặt, bảo hành và chăm sóc khách hàng.
3. **Vận hành quản trị & CMS:** Quản lý danh mục sản phẩm, kho vận, mua hàng, công nợ và xuất bản nội dung đa ngôn ngữ.
4. **Bảo mật & Tuân thủ pháp luật:** Phát hiện, ngăn chặn truy cập trái phép, gian lận, tấn công hệ thống và đáp ứng nghĩa vụ kế toán, thuế, thanh tra theo luật định.
5. **Thông báo giao dịch:** Gửi email hoặc thông báo đẩy (Web Push) liên quan trực tiếp đến đơn hàng, tài khoản hoặc bảo mật khi quản trị viên cấu hình rõ ràng.

## 4. Chính sách dữ liệu người dùng Google API Services

Việc **{{BRAND_NAME}}** truy cập, sử dụng, lưu trữ và chuyển giao thông tin nhận được từ Google APIs tuân thủ nghiêm ngặt **Google API Services User Data Policy**, bao gồm các yêu cầu **Limited Use** (Sử dụng giới hạn):
- Chúng tôi **chỉ** sử dụng thông tin tài khoản Google cơ bản (`openid`, `email`, `profile`) để xác thực đăng nhập và hiển thị danh tính người dùng trong hệ thống.
- Chúng tôi **không** bán, cho thuê hoặc trao đổi dữ liệu người dùng Google cho bên thứ ba.
- Chúng tôi **không** sử dụng dữ liệu người dùng Google cho quảng cáo mục tiêu, môi giới dữ liệu (data brokering), chấm điểm tín dụng hay huấn luyện mô hình AI/ML.
- Việc nhân sự kỹ thuật tiếp cận dữ liệu bị giới hạn ở mức tối thiểu cần thiết để khắc phục sự cố, bảo vệ an ninh hoặc tuân thủ yêu cầu pháp lý.
- Token OAuth và khóa bí mật tích hợp được mã hóa ở tầng máy chủ (`AES-256-GCM`) và tuyệt đối không lộ ra mã nguồn trình duyệt.

## 5. Cookie & Công nghệ lưu trữ cục bộ

Hệ thống sử dụng các cookie và bộ nhớ trình duyệt thiết yếu sau:
- **Cookie phiên đăng nhập (`HttpOnly`, `SameSite`, `Secure` ở môi trường HTTPS):** Duy trì trạng thái xác thực an toàn và bảo vệ chống giả mạo yêu cầu (CSRF).
- **Lưu trữ cục bộ (`localStorage`):** Lưu tùy chọn giao diện người dùng (ngôn ngữ, chủ đề sáng/tối, trạng thái thanh bên).
- Chúng tôi **không** sử dụng cookie theo dõi quảng cáo của bên thứ ba. Bạn có thể xóa hoặc chặn cookie trong cài đặt trình duyệt; tuy nhiên, việc chặn cookie phiên thiết yếu có thể khiến chức năng đăng nhập không hoạt động.

## 6. Chia sẻ dữ liệu & Nhà cung cấp hạ tầng

Chúng tôi không bán hoặc chia sẻ dữ liệu cá nhân cho bất kỳ bên thứ ba nào ngoài các trường hợp cần thiết và hợp pháp sau:
- **Hạ tầng kỹ thuật được ủy quyền:** Nhà cung cấp cơ sở dữ liệu (như MongoDB Atlas), lưu trữ hình ảnh/media (Cloudinary hoặc S3-compatible), dịch vụ gửi email giao dịch (SMTP/email provider) do quản trị viên hệ thống chủ động cấu hình và ký kết cam kết bảo mật.
- **Đối tác vận chuyển & Thanh toán:** Đơn vị giao nhận (GHN, GHTK, Viettel Post hoặc đơn vị vận chuyển/lắp đặt được chỉ định) và cổng thanh toán chỉ nhận thông tin tối thiểu cần thiết (tên, số điện thoại, địa chỉ, giá trị thu hộ) để hoàn thành giao dịch.
- **Nhà cung cấp AI đám mây (nếu được bật):** Khi quản trị viên chủ động cấu hình nhà cung cấp AI đám mây, chỉ nội dung đầu vào của tác vụ được gửi qua kết nối mã hóa; không tự động gửi mật khẩu, token hay dữ liệu tài chính nhạy cảm.
- **Yêu cầu pháp lý:** Khi có văn bản yêu cầu hợp pháp từ cơ quan nhà nước có thẩm quyền, tòa án hoặc để bảo vệ quyền và lợi ích hợp pháp của người dùng và hệ thống.

## 7. Thời hạn lưu trữ & Chuyển dữ liệu

- **Dữ liệu tài khoản:** Được lưu giữ trong suốt thời gian tài khoản còn hiệu lực và xóa/ẩn danh trong thời gian hợp lý sau khi có yêu cầu hợp lệ (ngoại trừ phần cần lưu theo luật định).
- **Chứng từ giao dịch, đơn hàng & hóa đơn:** Được lưu trữ theo thời hạn bắt buộc của pháp luật kế toán và thuế hiện hành (thông thường từ 5 đến 10 năm tùy loại chứng từ).
- **Nhật ký bảo mật & kiểm toán (`AuditLog`):** Được lưu giữ định kỳ để phục vụ truy vết sự cố, phòng chống gian lận và tuân thủ vận hành.
- **Chuyển dữ liệu qua biên giới:** Trong trường hợp hạ tầng đám mây được đặt ngoài lãnh thổ Việt Nam, việc truyền tải luôn được mã hóa đầu-cuối (TLS) và chỉ làm việc với nhà cung cấp đáp ứng tiêu chuẩn an toàn thông tin quốc tế.

## 8. Biện pháp kỹ thuật bảo vệ dữ liệu

Chúng tôi áp dụng nhiều lớp bảo vệ theo chuẩn công nghiệp:
- Mã hóa đường truyền toàn trình bằng **TLS/HTTPS**.
- Mã hóa dữ liệu nhạy cảm và khóa tích hợp ở trạng thái nghỉ (at rest) bằng **AES-256-GCM**.
- Tách biệt nghiêm ngặt ranh giới **Client / Server**, kiểm tra phân quyền (RBAC) tại mọi API route trước khi đọc hoặc xử lý dữ liệu.
- Cơ chế thu hồi phiên đăng nhập tức thì (revoked sessions fail-closed), giới hạn tần suất theo IP (rate limiting) và kiểm tra tính hợp lệ dữ liệu đầu vào bằng schema (Zod).
- Khử mã độc (HTML sanitization) cho nội dung soạn thảo giàu định dạng để ngăn ngừa tấn công XSS.
- Thiết lập các HTTP Security Headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, kiểm soát frame).

Khi phát hiện sự cố bảo mật ảnh hưởng đến dữ liệu cá nhân, chúng tôi sẽ khoanh vùng, khắc phục kịp thời và thông báo tới quản trị viên/người dùng bị ảnh hưởng cũng như cơ quan có thẩm quyền theo quy định pháp luật.

## 9. Quyền của chủ thể dữ liệu

Theo quy định pháp luật hiện hành, bạn có các quyền sau đối với dữ liệu cá nhân của mình:
1. **Quyền được biết & đồng ý:** Được thông báo rõ ràng về mục đích, phạm vi và cách thức xử lý dữ liệu.
2. **Quyền truy cập & chỉnh sửa:** Xem và yêu cầu cập nhật thông tin cá nhân chưa chính xác hoặc đã thay đổi.
3. **Quyền xuất dữ liệu:** Yêu cầu cung cấp bản sao dữ liệu cá nhân ở định dạng phổ biến.
4. **Quyền xóa dữ liệu & rút lại sự đồng ý:** Yêu cầu xóa tài khoản hoặc rút lại sự đồng ý xử lý (lưu ý một số chứng từ giao dịch bắt buộc lưu giữ theo luật kế toán/thuế).
5. **Quyền hạn chế hoặc phản đối xử lý:** Yêu cầu tạm dừng một số hoạt động xử lý không thiết yếu.
6. **Quyền khiếu nại:** Gửi phản ánh tới chúng tôi hoặc cơ quan bảo vệ dữ liệu có thẩm quyền nếu phát hiện dấu hiệu vi phạm.

Để thực hiện bất kỳ quyền nào nêu trên, vui lòng gửi yêu cầu tới **{{CONTACT_EMAIL}}**. Chúng tôi sẽ xác minh danh tính người yêu cầu và phản hồi trong vòng tối đa **15 ngày làm việc** (trừ trường hợp pháp luật có quy định khác).

## 10. Quyền riêng tư của trẻ em

Nền tảng và các cổng giao dịch B2B/quản trị của {{BRAND_NAME}} hướng đến cá nhân từ đủ 18 tuổi trở lên và các tổ chức/doanh nghiệp hợp pháp. Chúng tôi không cố ý thu thập dữ liệu cá nhân của trẻ em dưới 16 tuổi. Nếu phát hiện dữ liệu được cung cấp ngoài ý muốn mà chưa có sự đồng ý của phụ huynh/người giám hộ hợp pháp, vui lòng liên hệ ngay để chúng tôi xóa bỏ.

## 11. Liên kết tới dịch vụ bên thứ ba

Hệ thống hoặc website có thể chứa liên kết dẫn tới nền tảng bên thứ ba (ví dụ: Google, Vimeo, YouTube, Spotify, mạng xã hội, trang tra cứu vận đơn). Chúng tôi không kiểm soát và không chịu trách nhiệm về nội dung hoặc chính sách bảo mật của các trang web bên thứ ba này. Bạn nên xem kỹ chính sách riêng của từng dịch vụ trước khi cung cấp thông tin.

## 12. Thay đổi Chính sách bảo mật

Chúng tôi có thể định kỳ cập nhật Chính sách bảo mật này để phản ánh thay đổi về tính năng, hạ tầng kỹ thuật hoặc yêu cầu pháp lý mới. Mọi cập nhật sẽ được công bố trực tiếp tại trang này kèm theo **Ngày hiệu lực** và **Phiên bản** mới nhất. Việc bạn tiếp tục sử dụng Nền tảng sau khi chính sách cập nhật có hiệu lực đồng nghĩa với việc bạn đã đọc và chấp nhận các thay đổi đó.

## 13. Thông tin liên hệ

Nếu bạn có bất kỳ câu hỏi, góp ý hoặc yêu cầu liên quan đến Chính sách bảo mật và bảo vệ dữ liệu cá nhân, vui lòng liên hệ:
- **Thương hiệu:** {{BRAND_NAME}}
- **Đơn vị pháp nhân:** {{COMPANY_NAME}}
- **Mã số thuế:** {{TAX_CODE}}
- **Địa chỉ:** {{COMPANY_ADDRESS}}
- **Email:** {{CONTACT_EMAIL}}
- **Hotline:** {{CONTACT_PHONE}}
- **Website:** {{WEBSITE}}

Tham khảo thêm [Điều khoản sử dụng dịch vụ](/terms) của chúng tôi.
