import { Suspense } from "react";
import { DoorScreen } from "./_components/DoorScreen";

// BRIEF-147: `useSearchParams` in the screen needs the Suspense boundary.
export default function DoorPage() {
  return (
    <Suspense>
      <DoorScreen />
    </Suspense>
  );
}
