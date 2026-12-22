import { HelpCircle, LogIn } from 'lucide-react';
import type { User } from 'firebase/auth';
import { ActiveTab } from '../types/hangul';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  dueCount: number;
  onOpenHelp: () => void;
  onOpenDataModal: () => void;
  user: User | null;
  onSignIn: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  dueCount,
  onOpenHelp,
  onOpenDataModal,
  user,
  onSignIn,
}: HeaderProps) {
  const navItems: { id: ActiveTab; label: string; count?: number }[] = [
    { id: 'analyzer', label: 'Phân tích' },
    { id: 'archive', label: 'Lưu trữ' },
    { id: 'review', label: 'Ôn tập', count: dueCount > 0 ? dueCount : undefined },
  ];

  const userInitial = (user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-30 border-b border-[#EBD8C3] bg-[#FFFBF5]/92 backdrop-blur-md dark:border-[#523E33] dark:bg-[#2E231D]/92">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Wordmark-only brand identity (minhann) */}
        <button
          type="button"
          onClick={() => onSelectTab('analyzer')}
          className="inline-flex items-center rounded-full px-1 py-1 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940]"
        >
          <span className="text-2xl font-extrabold tracking-tight text-[#B84A24] dark:text-[#FFB76D]">
            minhann
          </span>
        </button>

        {/* Zone 2: Playful pill navigation bar */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden items-center gap-1 rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/55 p-1 sm:flex dark:border-[#523E33] dark:bg-[#3A2C24]"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-bold transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] ${
                  isActive
                    ? 'bg-[#FFFFFF] text-[#B84A24] shadow-[0_2px_10px_-2px_rgba(170,105,91,0.22)] dark:bg-[#523E33] dark:text-[#FFB76D]'
                    : 'text-[#735343] hover:bg-[#FFFFFF]/60 hover:text-[#4E3629] dark:text-[#D8BFA9] dark:hover:bg-[#2E231D]/60 dark:hover:text-[#FDF3E7]'
                }`}
              >
                {item.label}
                {item.count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums leading-none ${
                      isActive
                        ? 'bg-[#FEE8DD] text-[#B84A24] dark:bg-[#2E231D] dark:text-[#FFD283]'
                        : 'bg-[#EABD86]/40 text-[#5C412E] dark:bg-[#2E231D] dark:text-[#D8BFA9]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenDataModal}
            className="rounded-full px-4 py-1.5 text-sm font-bold text-[#735343] transition-all hover:bg-[#FFFFFF]/60 hover:text-[#4E3629] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] dark:text-[#D8BFA9] dark:hover:bg-[#2E231D]/60 dark:hover:text-[#FDF3E7]"
          >
            Dữ liệu
          </button>
        </nav>

        {/* Zone 3: Pill account trigger & Help (?) button (contains theme switch & color guide) */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onOpenDataModal}
              title={`Đã đồng bộ: ${user.displayName || user.email || 'Tài khoản Google'}`}
              aria-label="Mở thông tin tài khoản và đồng bộ"
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#9FAF64]/60 bg-[#B2D0B5]/55 text-xs font-extrabold text-[#315236] transition-transform hover:scale-105 whitespace-nowrap shrink-0 dark:border-[#B2D0B5]/50 dark:bg-[#9FAF64]/30 dark:text-[#D4E69E]"
            >
              {userInitial}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              aria-label="Đăng nhập với Google"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-3.5 text-xs font-bold text-[#4E3629] shadow-[0_2px_8px_-3px_rgba(170,105,91,0.18)] transition-all hover:border-[#F97940]/50 hover:bg-[#FEE8DD]/60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7] dark:hover:bg-[#523E33]"
            >
              <LogIn className="h-3.5 w-3.5 text-[#B84A24] dark:text-[#FFB76D]" />
              <span className="hidden sm:inline">Đăng nhập</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenHelp}
            title="Trợ giúp, hướng dẫn màu & giao diện"
            aria-label="Mở trợ giúp, hướng dẫn màu và cài đặt giao diện"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#EBD8C3] bg-[#FFFFFF] text-[#735343] shadow-[0_2px_8px_-3px_rgba(170,105,91,0.18)] transition-colors hover:border-[#F97940]/50 hover:bg-[#FEE8DD]/65 hover:text-[#B84A24] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97940] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#F6E2C7] dark:hover:bg-[#523E33] dark:hover:text-[#FFB76D]"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Cute pill mobile sub-nav */}
      <nav
        aria-label="Điều hướng di động"
        className="flex items-center justify-around gap-1 border-t border-[#EBD8C3]/80 bg-[#F9E5CC]/40 px-2 py-2 sm:hidden dark:border-[#523E33] dark:bg-[#2E231D]"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`rounded-full px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#FFFFFF] text-[#B84A24] shadow-xs dark:bg-[#523E33] dark:text-[#FFB76D]'
                  : 'text-[#735343] dark:text-[#D8BFA9]'
              }`}
            >
              {item.label}
              {item.count !== undefined ? ` (${item.count})` : ''}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenDataModal}
          className="rounded-full px-3 py-1 text-xs font-bold text-[#735343] whitespace-nowrap shrink-0 dark:text-[#D8BFA9]"
        >
          Dữ liệu
        </button>
      </nav>
    </header>
  );
}
