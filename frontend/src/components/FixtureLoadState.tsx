import { Link } from "react-router";

interface Props {
  status: "loading" | "error";
  message?: string;
  retry?: () => void;
  simulateError?: boolean;
}

export default function FixtureLoadState({ status, message, retry, simulateError }: Props) {
  if (status === "loading") {
    return <div className="loading-stack fixture-load-state" role="status" aria-label="Đang tải dữ liệu đề xuất"><div className="fixture-load-state__skeletons" aria-hidden="true"><div className="loading-skeleton" /><div className="loading-skeleton" /><div className="loading-skeleton" /></div><span className="fixture-load-state__message">Đang tải snapshot đề xuất…</span></div>;
  }
  return (
    <div className="empty-state empty-state--error fixture-load-state" role="alert">
      <strong className="fixture-load-state__title">Không tải được đề xuất.</strong>
      <p className="fixture-load-state__message">{message}</p>
      <div className="empty-state__actions">
        <button className="button-secondary" type="button" onClick={retry}>Thử lại</button>
        {simulateError && <Link className="button-secondary" to="?">Tắt mô phỏng lỗi</Link>}
      </div>
    </div>
  );
}
