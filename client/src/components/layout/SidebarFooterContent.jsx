import {
  SidebarFooter,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  Bell,
  ChevronsUpDown,
  CircleUserRound,
  LogOut,
  Settings,
} from "lucide-react";

import { Link } from "react-router-dom";
import { useEffect } from "react";
import { toast } from "sonner";

import useLogout from "@/hooks/useLogout";
import useUser from "@/hooks/useUser";

export default function SidebarFooterContent() {
  const logout = useLogout();
  const { userData, getUser, axiosPrivate } = useUser();

  useEffect(() => {
    const loadInfo = async () => {
      try {
        await getUser();
      } catch (err) {
        console.error(err);
        toast.error("Không thể lấy thông tin người dùng");
      }
    };

    loadInfo();
  }, [axiosPrivate]);

  const userName = userData?.name || "Người dùng";
  const userEmail = userData?.email || "Chưa có email";
  const userInitial = userName.trim().charAt(0).toUpperCase() || "U";

  return (
    <SidebarFooter className="border-t border-rule bg-paper-2 p-3">
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                className="h-auto rounded-pill border border-rule bg-paper px-2.5 py-2 text-ink transition-colors hover:border-rule-strong hover:bg-paper-3 data-[state=open]:border-ink data-[state=open]:bg-paper-3"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-ink text-sm font-semibold text-paper-2">
                  {userInitial}
                </div>

                <div className="grid min-w-0 flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-medium text-ink">
                    {userName}
                  </span>

                  <span className="truncate text-xs text-ink-muted">
                    {userEmail}
                  </span>
                </div>

                <ChevronsUpDown className="ml-auto size-4 shrink-0 text-ink-muted" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              side="top"
              align="end"
              sideOffset={10}
              className="furrow-entry w-[var(--radix-dropdown-menu-trigger-width)] min-w-60 border-0 p-1.5 text-ink"
            >
              <DropdownMenuLabel className="p-2 font-normal">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-ink text-sm font-semibold text-paper-2">
                    {userInitial}
                  </div>

                  <div className="grid min-w-0 flex-1 leading-tight">
                    <span className="truncate text-sm font-medium text-ink">
                      {userName}
                    </span>

                    <span className="truncate text-xs text-ink-muted">
                      {userEmail}
                    </span>
                  </div>
                </div>
              </DropdownMenuLabel>

              <DropdownMenuSeparator className="bg-rule" />

              <DropdownMenuGroup>
                <DropdownMenuItem
                  asChild
                  className="cursor-pointer rounded-pill text-ink-2 focus:bg-paper-3 focus:text-ink"
                >
                  <Link to="/user/account">
                    <CircleUserRound className="size-4" />
                    Tài khoản
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem
                  asChild
                  className="cursor-pointer rounded-pill text-ink-2 focus:bg-paper-3 focus:text-ink"
                >
                  <Link to="/user/notifications">
                    <Bell className="size-4" />
                    Thông báo
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem
                  asChild
                  className="cursor-pointer rounded-pill text-ink-2 focus:bg-paper-3 focus:text-ink"
                >
                  <Link to="/user/account">
                    <Settings className="size-4" />
                    Cài đặt
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuGroup>

              <DropdownMenuSeparator className="bg-rule" />

              <DropdownMenuItem
                onClick={logout}
                className="cursor-pointer rounded-pill text-error focus:bg-error-soft focus:text-error"
              >
                <LogOut className="size-4" />
                Đăng xuất
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
  );
}
