export interface ToastData {
  id: string;
  title: string;
  message: string;
  type: "reminder" | "info" | "success" | "warning";
  autoDismissMs?: number;
}
