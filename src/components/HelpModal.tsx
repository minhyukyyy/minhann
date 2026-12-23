import { BookOpen, Moon, Palette, Sun, X } from 'lucide-react';
import { ThemeMode } from '../types/hangul';
import { POS_LEGEND_LIST, SYNTAX_LEGEND_LIST } from '../utils/colorSystem';

interface HelpModalProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onClose: () => void;
}

export function HelpModal({ theme, onToggleTheme, onClose }: HelpModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231A15]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-6 shadow-[0_18px_48px_-14px_rgba(78,54,41,0.3)] dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-dashed border-[#EBD8C3] pb-4 dark:border-[#523E33]">
          <div>
            <h2
              id="help-modal-title"
              className="text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]"
            >
              Trợ giúp &amp; Giao diện minhann
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#735343] dark:text-[#D8BFA9]">
              Chuyển chế độ sáng/tối, xem hướng dẫn mã màu và cách học hiệu quả.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại trợ giúp"
            className="rounded-full p-1.5 text-[#8C6B59] hover:bg-[#FEE8DD]/70 hover:text-[#4E3629] dark:text-[#D8BFA9] dark:hover:bg-[#3A2C24]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Theme Switcher inside Help */}
        <section className="mt-5 rounded-2xl border border-[#EBD8C3] bg-[#FEE8DD]/40 p-4 dark:border-[#523E33] dark:bg-[#3A2C24]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Giao diện Sáng / Tối
              </h3>
              <p className="mt-0.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
                {theme === 'dark'
                  ? 'Đang dùng giao diện tối nâu cacao dịu mắt.'
                  : 'Đang dùng giao diện sáng giấy kem pastel.'}
              </p>
            </div>
            <div className="inline-flex items-center gap-1 rounded-full border border-[#EBD8C3] bg-[#FFFDF9] p-1 dark:border-[#523E33] dark:bg-[#2E231D]">
              <button
                type="button"
                onClick={() => {
                  if (theme !== 'light') onToggleTheme();
                }}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  theme === 'light'
                    ? 'bg-[#FFDB7B]/65 text-[#4E3629] shadow-xs'
                    : 'text-[#735343] hover:text-[#4E3629] dark:text-[#D8BFA9]'
                }`}
              >
                <Sun className="h-3.5 w-3.5 text-[#D97A1A]" />
                Sáng
              </button>
              <button
                type="button"
                onClick={() => {
                  if (theme !== 'dark') onToggleTheme();
                }}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  theme === 'dark'
                    ? 'bg-[#523E33] text-[#FFE099] shadow-xs'
                    : 'text-[#735343] hover:text-[#4E3629]'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Tối
              </button>
            </div>
          </div>
        </section>

        {/* Color Legend Guide */}
        <section className="mt-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
            <Palette className="h-4 w-4 text-[#B84A24] dark:text-[#FFB76D]" />
            Hướng dẫn hai hệ thống màu
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-4 dark:border-[#523E33] dark:bg-[#3A2C24]/70">
              <h4 className="mb-2.5 text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                A. Từ loại &amp; Hình thái
              </h4>
              <div className="grid grid-cols-1 gap-y-1.5">
                {POS_LEGEND_LIST.map((item) => (
                  <div key={item.key} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/5"
                      style={{ backgroundColor: item.hex }}
                      aria-hidden="true"
                    />
                    <span className="w-11 font-mono text-[11px] font-bold text-[#735343] dark:text-[#D8BFA9]">
                      {item.shortCode}
                    </span>
                    <span className="font-medium text-[#5C412E] dark:text-[#E8D4C2]">
                      {item.labelVi}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-4 dark:border-[#523E33] dark:bg-[#3A2C24]/70">
              <h4 className="mb-2.5 text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                B. Cụm trên cây cấu trúc câu
              </h4>
              <div className="grid grid-cols-1 gap-y-1.5">
                {SYNTAX_LEGEND_LIST.map((item) => (
                  <div key={item.key} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/5"
                      style={{ backgroundColor: item.hex }}
                      aria-hidden="true"
                    />
                    <span className="w-12 font-mono text-[11px] font-bold text-[#735343] dark:text-[#D8BFA9]">
                      {item.shortCode}
                    </span>
                    <span className="font-medium text-[#5C412E] dark:text-[#E8D4C2]">
                      {item.labelVi}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
            Trên sơ đồ cây cú pháp: nghĩa <strong className="text-[#D97518] dark:text-[#FFB76D]">màu cam</strong> là từ mang nghĩa chính (danh từ, động từ, trạng từ...); nghĩa <strong className="text-[#9333C6] dark:text-[#D8A8FF]">màu tím</strong> là trợ từ, đuôi câu và yếu tố ngữ pháp.
          </p>
        </section>

        {/* How to use */}
        <section className="mt-5 rounded-2xl border border-[#EBD8C3] bg-[#C8E4E8]/30 p-4 dark:border-[#523E33] dark:bg-[#6C909E]/20">
          <div className="mb-2 flex items-center gap-2 text-sm font-extrabold text-[#315462] dark:text-[#C8E4E8]">
            <BookOpen className="h-4 w-4" />
            Hướng dẫn cách sử dụng nhanh
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-[#4E3629] dark:text-[#E8D4C2]">
            <li>
              <strong>1. Phân tích:</strong> Nhập câu, từ vựng, ngữ pháp, thành ngữ hoặc danh sách nhiều từ/ngữ pháp rồi nhấn <strong>Phân tích</strong> (hoặc <kbd className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] dark:bg-[#2E231D]">Ctrl/Cmd + Enter</kbd>).
            </li>
            <li>
              <strong>2. Cây cú pháp tương tác:</strong> Nhấn trực tiếp vào từng hình vị hoặc nhãn cụm bên dưới sơ đồ cây để mở thẻ giải thích gồm <em>Định nghĩa</em>, <em>Các ví dụ</em> và <em>Khám phá liên quan</em>, rồi bấm <strong>Thêm vào Luyện tập</strong> để lưu.
            </li>
            <li>
              <strong>3. Lưu trữ:</strong> Mọi kiến thức đã lưu nằm trong mục <strong>Lưu trữ</strong>, có thể tìm kiếm, lọc theo TOPIK, mở lại nguyên cây cú pháp, chỉnh sửa trực tiếp hoặc xóa.
            </li>
            <li>
              <strong>4. Ôn tập (3 chế độ):</strong>
              <span className="block pl-3">
                • <strong>Flashcard:</strong> Ôn lặp lại ngắt quãng (SRS), giữ chuỗi học hàng ngày và giải thích lỗi bằng AI.<br />
                • <strong>Shadowing (Nghe):</strong> Dán link YouTube có phụ đề tiếng Hàn (hoặc dán transcript/SRT), chọn câu theo kiến thức đã học hoặc toàn video, gõ điền chỗ trống theo độ khó và bấm mốc thời gian để nhảy đúng giây phát video.<br />
                • <strong>Reading (Đọc hiểu):</strong> Tạo bài đọc theo cấp độ TOPIK hoặc dán bài đọc riêng; AI tạo bài tập trắc nghiệm &amp; tự luận kèm chấm điểm góp ý.
              </span>
            </li>
          </ul>
        </section>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#DD5A28] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#C74B1C] dark:bg-[#FFB76D] dark:text-[#2E1E14]"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
