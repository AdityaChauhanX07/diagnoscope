import { Outlet } from "react-router";
import { useData } from "./QuestionLayout";

// The evidence pages share the assignment's data; the sidebar links to them.
export function EvidenceLayout() {
  return <Outlet context={useData()} />;
}
