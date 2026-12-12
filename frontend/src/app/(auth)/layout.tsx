const AuthLayout = ({ children }: LayoutProps<"/">) => {
  return (
    <main className="flex flex-1 items-center justify-center px-4">
      {children}
    </main>
  );
};

export default AuthLayout;
