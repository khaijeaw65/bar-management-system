import type { EventEditorState } from "../../_hooks/useEventEditor";
import { CategoryField } from "./CategoryField";
import { EditorTextField } from "./EditorTextField";
import { EventPosterField } from "./EventPosterField";
import { KindField } from "./KindField";
import { TicketSaleFields } from "./TicketSaleFields";
import { WhenFields } from "./WhenFields";

// cms·3 / ·4: the fields in the board's order.
export function EditorForm({ editor, onManageCategories }: Readonly<{ editor: EventEditorState; onManageCategories: () => void }>) {
  const { draft, errors, update, upload } = editor;

  return (
    <div className="flex flex-col gap-3">
      <KindField value={draft.kind} locked={editor.saved?.status === "published"} onChange={(kind) => update({ kind })} />
      <CategoryField value={draft.categoryId} onChange={(categoryId) => update({ categoryId })} onManage={onManageCategories} />
      <EditorTextField label="ชื่ออีเวนต์" value={draft.title} error={errors.title} onChange={(title) => update({ title })} />
      <EditorTextField label="รายละเอียด" multiline value={draft.description} error={errors.description} onChange={(description) => update({ description })} />
      <WhenFields draft={draft} errors={errors} onChange={update} />
      <EditorTextField label="นักดนตรี / DJ" value={draft.performer} error={errors.performer} onChange={(performer) => update({ performer })} />
      <EditorTextField
        label="ค่านักดนตรี"
        suffix="บาท"
        hint="นับเป็นค่าใช้จ่ายของวันงาน เมื่อเผยแพร่และไม่ยกเลิก"
        value={draft.fee}
        error={errors.fee}
        onChange={(fee) => update({ fee })}
      />
      {draft.kind === "ticketed" ? <TicketSaleFields editor={editor} /> : null}
      <EventPosterField
        poster={draft.poster}
        upload={upload.state}
        onPick={(file) => void upload.pick(file)}
        onRemove={() => {
          upload.cancel();
          update({ poster: null });
        }}
      />
    </div>
  );
}
