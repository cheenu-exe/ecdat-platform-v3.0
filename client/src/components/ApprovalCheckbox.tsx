import { Check } from "lucide-react";

/** A native, keyboard-accessible checkbox with a full-row hit target.
 * Approval meaning is kept visible; none of the details are hidden.
 */
export function ApprovalCheckbox({ title, detail, checked, onChange, disabled = false }: {
  title: string; detail?: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean;
}) {
  return <label className="ecdat-approval-option" data-checked={checked} data-disabled={disabled}>
    <span className="ecdat-approval-check" style={{alignSelf:"center",width:20,height:20,flex:"0 0 20px"}}><input className="ecdat-checkbox" style={{width:20,height:20,minHeight:20,maxHeight:20}} type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} /><Check className="ecdat-approval-mark" aria-hidden="true"/></span>
    <span className="ecdat-approval-copy"><span className="ecdat-approval-title">{title}</span>{detail && <span className="ecdat-approval-detail">{detail}</span>}</span>
  </label>;
}
