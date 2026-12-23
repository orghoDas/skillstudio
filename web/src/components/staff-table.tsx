import { TableScroll } from "./table-scroll";

/** A table for staff. On phones each row becomes a card, and the roles keep it a table for screen readers. */
export function StaffTable({ label, columns, rows }: { label: string; columns: string[]; rows: { key: string; cells: React.ReactNode[] }[] }) {
  return (
    <TableScroll label={label}>
      <table role="table" className="staff-table">
        <thead role="rowgroup"><tr role="row">{columns.map((column) => <th key={column} role="columnheader" scope="col">{column}</th>)}</tr></thead>
        <tbody role="rowgroup">{rows.map(({ key, cells }) => (
          <tr key={key} role="row">{cells.map((cell, index) => <td key={columns[index]} role="cell" data-column={columns[index]}>{cell}</td>)}</tr>
        ))}</tbody>
      </table>
    </TableScroll>
  );
}
