import { useEffect, useState, type RefObject } from "react";

/** Whether something is too wide for its frame, and whether part of it is still out of sight to the right. */
export function useOverflow(frame: RefObject<HTMLElement | null>) {
  const [state, setState] = useState({ wide: false, more: false });
  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    const update = () => {
      const wide = box.scrollWidth > box.clientWidth + 1;
      const more = wide && box.scrollLeft + box.clientWidth < box.scrollWidth - 8;
      setState((was) => was.wide === wide && was.more === more ? was : { wide, more });
    };
    const observer = new ResizeObserver(update);
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    box.addEventListener("scroll", update, { passive: true });
    return () => { observer.disconnect(); box.removeEventListener("scroll", update); };
  }, [frame]);
  return state;
}
