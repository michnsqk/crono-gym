/**
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AppleSelect } from "./AppleSelect";

const OPTIONS = [
  { value: "", label: "Todos" },
  { value: "chest", label: "Pectorales" },
  { value: "back", label: "Espalda" },
];

describe("AppleSelect", () => {
  afterEach(cleanup);

  it("displays the currently selected option label", () => {
    render(
      <AppleSelect
        value="chest"
        onChange={vi.fn()}
        options={OPTIONS}
        ariaLabel="Músculo"
      />,
    );

    const trigger = screen.getByRole("combobox", { name: "Músculo" });
    expect(trigger.textContent).toContain("Pectorales");
  });

  it("opens listbox on click, selects an option, and calls onChange", () => {
    const onChange = vi.fn();
    render(
      <AppleSelect
        value=""
        onChange={onChange}
        options={OPTIONS}
        ariaLabel="Músculo"
      />,
    );

    const trigger = screen.getByRole("combobox", { name: "Músculo" });
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeTruthy();

    fireEvent.click(screen.getByRole("option", { name: "Espalda" }));
    expect(onChange).toHaveBeenCalledWith("back");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("closes on Escape and respects disabled state", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <AppleSelect
        value="chest"
        onChange={onChange}
        options={OPTIONS}
        ariaLabel="Músculo"
      />,
    );

    const trigger = screen.getByRole("combobox", { name: "Músculo" });
    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();

    rerender(
      <AppleSelect
        value="chest"
        onChange={onChange}
        options={OPTIONS}
        ariaLabel="Músculo"
        disabled
      />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Músculo" }));
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
