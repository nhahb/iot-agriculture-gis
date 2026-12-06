import {
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

import { Sprout } from "lucide-react";
import { Link } from "react-router-dom";
import ThemeToggle from "./ThemeToggle";

export default function SidebarHeaderContent() {
  return (
    <SidebarHeader className="border-b border-rule bg-paper-2 p-3">
      <SidebarMenu>
        <SidebarMenuItem>
          <div className="flex items-center justify-between gap-2">
            <SidebarMenuButton
              size="lg"
              asChild
              className="h-12 flex-1 rounded-pill px-2 text-ink transition-colors hover:bg-paper-3 hover:text-ink"
            >
              <Link to="/dashboard">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-signal text-signal-ink">
                  <Sprout className="size-5" />
                </div>

                <div className="grid min-w-0 flex-1 text-left leading-tight">
                  <span className="truncate font-display text-sm font-semibold text-ink">
                    AgriMonitor
                  </span>
                  <span className="truncate text-xs text-ink-muted">
                    Nhật ký canh tác IoT
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>

            <ThemeToggle />
          </div>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarHeader>
  );
}
