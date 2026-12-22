import { LogIn, Moon, Sun } from 'lucide-react';
import type { User } from 'firebase/auth';
import { ActiveTab, ThemeMode } from '../types/hangul';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  dueCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenDataModal: () => void;
  user: User | null;
  onSignIn: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  dueCount,
  theme,
  onToggleTheme,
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
    <header className="sticky top-0 z-30 border-b border-[#E2E6EC] bg-[#FFFFFF]/95 backdrop-blur-sm dark:border-[#243044] dark:bg-[#0B0F17]/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('analyzer')}
          className="text-left text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] dark:text-[#F3F4F6] dark:focus-visible:ring-[#60A5FA]"
        >
          HANGUL AI
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Điều hướng chính" className="hidden items-center gap-6 sm:flex">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] ${
                  isActive
                    ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                    : 'text-[#525B6B] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]'
                }`}
              >
                {item.label}
                {item.count !== undefined && (
                  <span className="ml-1.5 font-mono text-xs tabular-nums text-[#525B6B] dark:text-[#94A3B8]">
                    ({item.count})
                  </span>
                )}
                {isActive && (
                  <span className="absolute right-0 -bottom-[19px] left-0 h-[2px] bg-[#1E3A8A] dark:bg-[#60A5FA]" />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenDataModal}
            className="py-1 text-sm font-medium text-[#525B6B] transition-colors hover:text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]"
          >
            Dữ liệu
          </button>
        </nav>

        {/* Zone 3: Account trigger & theme toggle */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onOpenDataModal}
              title={`Đã đồng bộ: ${user.displayName || user.email || 'Tài khoản Google'}`}
              aria-label="Mở thông tin tài khoản và đồng bộ"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#16A34A]/40 bg-[#16A34A]/10 text-xs font-bold text-[#15803D] transition-colors hover:bg-[#16A34A]/20 whitespace-nowrap shrink-0 dark:border-[#4ADE80]/40 dark:bg-[#16A34A]/20 dark:text-[#86EFAC]"
            >
              {userInitial}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              aria-label="Đăng nhập với Google"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E6EC] px-3 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] dark:border-[#243044] dark:text-[#CBD5E1] dark:hover:bg-[#1C2536] dark:hover:text-[#F3F4F6]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng nhập</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E6EC] text-[#525B6B] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] dark:border-[#243044] dark:text-[#94A3B8] dark:hover:bg-[#1C2536] dark:hover:text-[#F3F4F6]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Compact mobile sub-nav */}
      <nav
        aria-label="Điều hướng di động"
        className="flex items-center justify-around border-t border-[#E2E6EC] px-2 py-2 sm:hidden dark:border-[#243044]"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                isActive
                  ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                  : 'text-[#525B6B] dark:text-[#94A3B8]'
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
          className="px-3 py-1 text-xs font-medium text-[#525B6B] whitespace-nowrap shrink-0 dark:text-[#94A3B8]"
        >
          Dữ liệu
        </button>
      </nav>
    </header>
  );
}
