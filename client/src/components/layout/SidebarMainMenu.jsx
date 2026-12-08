import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

import { navItems } from "@/components/layout/navItems";
import { ShieldCheck } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useNotificationContext } from "@/context/NotificationContext";
import useAuth from "@/hooks/useAuth";

export default function SidebarMainMenu() {
  const location = useLocation();
  const { unreadCount } = useNotificationContext();
  const { auth } = useAuth();
  const { isMobile, setOpenMobile } = useSidebar();

  const menuItems =
    auth?.role === "admin"
      ? [
          {
            title: "Quản trị hệ thống",
            url: "/admin",
            icon: ShieldCheck,
          },
          ...navItems,
        ]
      : navItems;

  const isItemActive = (url) => {
    if (url === "/dashboard") {
      return location.pathname === "/dashboard";
    }

    return (
      location.pathname === url || location.pathname.startsWith(`${url}/`)
    );
  };

  return (
    <SidebarContent className="bg-paper-2 px-2">
      <SidebarGroup className="py-4">
        <SidebarGroupLabel className="mb-1.5 px-2.5 text-xs font-medium text-ink-muted">
          Điều hướng
        </SidebarGroupLabel>

        <SidebarMenu className="gap-1">
          {menuItems.map((item) => {
            const active = isItemActive(item.url);
            const isNotificationItem = item.url === "/user/notifications";

            return (
              <SidebarMenuItem key={item.url}>
                <SidebarMenuButton
                  asChild
                  isActive={active}
                  className="h-10 rounded-pill px-3 text-ink-2 transition-colors hover:bg-paper-3 hover:text-ink data-[active=true]:bg-signal data-[active=true]:font-medium data-[active=true]:text-signal-ink data-[active=true]:hover:bg-signal-hover data-[active=true]:hover:text-signal-ink"
                >
                  <Link
                    to={item.url}
                    onClick={() => {
                      if (isMobile) setOpenMobile(false);
                    }}
                    className="flex w-full items-center gap-2.5"
                  >
                    <item.icon
                      className={`size-4 shrink-0 ${
                        active ? "text-signal-ink" : "text-ink-muted"
                      }`}
                    />

                    <span className="min-w-0 flex-1 truncate">
                      {item.title}
                    </span>

                    {isNotificationItem && unreadCount > 0 && (
                      <span
                        aria-label={`${unreadCount} thông báo chưa đọc`}
                        className="num ml-auto flex min-w-5 shrink-0 items-center justify-center rounded-pill bg-error px-1.5 py-0.5 text-xs font-medium leading-none text-error-ink"
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroup>
    </SidebarContent>
  );
}
