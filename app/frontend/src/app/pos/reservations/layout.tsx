import { ReservationsSubTabs } from "./_components/ReservationsSubTabs";

export default function ReservationsLayout({ children }: LayoutProps<"/pos/reservations">) {
  return (
    <div className="flex flex-col gap-4">
      <ReservationsSubTabs />
      {children}
    </div>
  );
}
