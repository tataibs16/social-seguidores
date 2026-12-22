import { useEffect } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";

interface Props {
  initialHTML: string;
  onChange: (html: string) => void;
  onEditor?: (editor: Editor | null) => void;
}

// Lightweight rich-text editor used only inside the dark admin email modal.
// Toolbar: Bold, Italic, Underline, Link, Bullet, H1, H2.
export default function RichTextEditor({ initialHTML, onChange, onEditor }: Props) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2] },
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" },
      }),
    ],
    content: initialHTML || "<p></p>",
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
  });

  // Expose editor instance to parent.
  useEffect(() => {
    onEditor?.(editor ?? null);
  }, [editor, onEditor]);

  // When parent swaps in a new template, replace the editor content.
  useEffect(() => {
    if (!editor) return;
    if (initialHTML && editor.getHTML() !== initialHTML) {
      editor.commands.setContent(initialHTML, { emitUpdate: false });
    }
  }, [initialHTML, editor]);

  if (!editor) return null;

  return (
    <div style={styles.wrapper}>
      <Toolbar editor={editor} />
      <div style={styles.editorBox}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const btn = (active: boolean): React.CSSProperties => ({
    ...styles.toolBtn,
    background: active ? "#8B5CF6" : "transparent",
    color: active ? "#fff" : "#ccc",
    borderColor: active ? "#8B5CF6" : "#3A2860",
  });

  const promptForLink = () => {
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("URL (leave blank to remove)", previous ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  return (
    <div style={styles.toolbar}>
      <button type="button" style={btn(editor.isActive("bold"))} onClick={() => editor.chain().focus().toggleBold().run()} title="Bold">
        <strong>B</strong>
      </button>
      <button type="button" style={btn(editor.isActive("italic"))} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italic">
        <em>I</em>
      </button>
      <button type="button" style={btn(editor.isActive("underline"))} onClick={() => editor.chain().focus().toggleUnderline().run()} title="Underline">
        <span style={{ textDecoration: "underline" }}>U</span>
      </button>
      <button type="button" style={btn(editor.isActive("link"))} onClick={promptForLink} title="Link">
        🔗
      </button>
      <span style={styles.divider} />
      <button type="button" style={btn(editor.isActive("heading", { level: 1 }))} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} title="Heading 1">
        H1
      </button>
      <button type="button" style={btn(editor.isActive("heading", { level: 2 }))} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} title="Heading 2">
        H2
      </button>
      <button type="button" style={btn(editor.isActive("bulletList"))} onClick={() => editor.chain().focus().toggleBulletList().run()} title="Bullet list">
        • List
      </button>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    background: "#0F0820",
    border: "1px solid #3A2860",
    borderRadius: 8,
    overflow: "hidden",
  },
  toolbar: {
    display: "flex",
    gap: 6,
    padding: "8px 10px",
    background: "#1A0E33",
    borderBottom: "1px solid #3A2860",
    flexWrap: "wrap",
    alignItems: "center",
  },
  toolBtn: {
    border: "1px solid #3A2860",
    padding: "4px 10px",
    borderRadius: 6,
    fontSize: 13,
    cursor: "pointer",
    fontFamily: "inherit",
    minWidth: 32,
  },
  divider: {
    width: 1,
    height: 18,
    background: "#3A2860",
    margin: "0 4px",
  },
  editorBox: {
    padding: "14px 16px",
    minHeight: 220,
    maxHeight: 380,
    overflowY: "auto",
    color: "#fff",
    fontSize: 14,
    lineHeight: 1.6,
  },
};
