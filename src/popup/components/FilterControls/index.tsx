import type { RequestTypeFilter } from '../../../capture/types';
import './styles.css';

type Props = {
  requestTypeFilter: RequestTypeFilter;
  filter: string;
  isMonitoring: boolean;
  onRequestTypeFilterChange: (type: RequestTypeFilter) => void;
  onFilterChange: (value: string) => void;
};

export function FilterControls(props: Props) {
  return <div class="filters">
    <label>Monitor: <select value={props.requestTypeFilter} disabled={props.isMonitoring}
      onChange={event => props.onRequestTypeFilterChange(event.currentTarget.value as RequestTypeFilter)}>
      <option value="fetch">Fetch/XHR</option><option value="all">All</option>
    </select></label>
    <input type="search" placeholder="Filter by URL..." aria-label="Filter by URL"
      value={props.filter} onInput={event => props.onFilterChange(event.currentTarget.value)} />
  </div>;
}
