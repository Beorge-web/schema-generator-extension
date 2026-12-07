import type { RequestSummary } from '../../../capture/types';
import './styles.css';

type Props = {
  requests: RequestSummary[];
  onPreview: (request: RequestSummary) => void;
  onLoadMore: () => void;
  hasMore: boolean;
};

export function RequestList({ requests, onPreview, onLoadMore, hasMore }: Props) {
  return <div class="request-list">
    {requests.map(request => <button class="request-item" key={request.id}
      onClick={() => onPreview(request)} title={request.error}>
      <span class="method">{request.method}</span>
      <span class="url">{request.url}</span>
      <span>{request.bodyState}</span>
    </button>)}
    {hasMore && <button onClick={onLoadMore}>Load more</button>}
    {requests.length === 0 && <p class="notice">No matching requests.</p>}
  </div>;
}
