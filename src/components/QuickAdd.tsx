import { useEffect, useRef, useState } from "react";
import { useTaskStore } from "../store/useTaskStore";
import { useUiStore } from "../store/useUiStore";

export function QuickAdd() {
  const add = useTaskStore((state) => state.add);
  const focusAddTick = useUiStore((state) => state.focusAddTick);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusAddTick === 0) return;
    inputRef.current?.focus();
  }, [focusAddTick]);

  const submit = () => {
    const title = value.trim();
    if (!title) return;
    void add(title);
    setValue("");
    inputRef.current?.focus();
  };

  return (
    <label className="quick-add">
      <span aria-hidden="true">+</span>
      <input
        ref={inputRef}
        value={value}
        placeholder="Thêm việc cần làm…"
        aria-label="Thêm việc cần làm"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          }
          if (event.key === "Escape" && value) {
            event.preventDefault();
            event.stopPropagation();
            setValue("");
          }
        }}
      />
    </label>
  );
}
