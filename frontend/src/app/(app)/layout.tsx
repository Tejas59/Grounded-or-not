import { NavBar } from "@/components/nav-bar";

const AppLayout = ({ children }: LayoutProps<"/">) => {
  return (
    <>
      <NavBar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
    </>
  );
};

export default AppLayout;
