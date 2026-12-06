import { Outlet } from "react-router-dom";
import { SidebarProvider, SidebarTrigger, Sidebar } from "../ui/sidebar";
import SidebarMainMenu from "./SidebarMainMenu";
import SidebarHeaderContent from "./SidebarHeaderContent";
import SidebarFooterContent from "./SidebarFooterContent";

const Layout = () => {
  return (
    <div className="flex min-h-screen w-full bg-paper text-ink">
      <SidebarProvider>
        <Sidebar className="border-r border-rule bg-paper-2">
          <SidebarHeaderContent />
          <SidebarMainMenu />
          <SidebarFooterContent />
        </Sidebar>

        <main className="relative min-w-0 flex-1 overflow-x-clip bg-paper">
          <div className="fixed bottom-4 left-4 z-50 md:hidden">
            <SidebarTrigger className="furrow-key size-10 text-ink hover:bg-paper-3" />
          </div>
          <Outlet />
        </main>
      </SidebarProvider>
    </div>
  );
};

export default Layout;
