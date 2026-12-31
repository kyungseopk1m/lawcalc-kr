// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

import { PrincipalInput } from "./PrincipalInput";

afterEach(cleanup);

let last = -1;
function Harness({ initial = 0 }: { initial?: number }) {
  const [value, setValue] = useState(initial);
  last = value;
  return (
    <>
      <PrincipalInput
        value={value}
        onChange={(v) => {
          setValue(v);
        }}
      />
      <button type="button" onClick={() => setValue(5_000)}>
        불러오기
      </button>
    </>
  );
}

const field = () => screen.getByRole<HTMLInputElement>("textbox");

describe("PrincipalInput", () => {
  it("숫자는 쉼표를 붙여 보여 주고 값으로 넘긴다", () => {
    render(<Harness />);
    fireEvent.change(field(), { target: { value: "1000000" } });
    expect(field().value).toBe("1,000,000");
    expect(last).toBe(1_000_000);
  });

  it("단위나 정수부가 없는 소수는 글자를 남긴 채 오류를 띄운다", () => {
    render(<Harness />);
    for (const text of ["1억", "5천만원", "1.5억", ".", ".5", "원"]) {
      fireEvent.change(field(), { target: { value: text } });
      expect(field().value).toBe(text);
      expect(last).toBe(0);
      expect(field().hasAttribute("aria-description")).toBe(false);
      expect(screen.getByText(/억·만 같은 단위는 쓸 수 없습니다/)).toBeTruthy();
    }
  });

  it("밖에서 값이 바뀌면 잘못 친 글자 대신 그 값을 보여 준다", () => {
    render(<Harness />);
    fireEvent.change(field(), { target: { value: "1억" } });
    fireEvent.click(screen.getByRole("button", { name: "불러오기" }));
    expect(field().value).toBe("5,000");
    expect(screen.queryByText(/억·만 같은 단위/)).toBeNull();
  });

  it("소수점을 한 글자씩 입력해도 뒤의 숫자가 정수에 붙지 않는다", () => {
    render(<Harness />);
    fireEvent.focus(field());
    for (const key of "1.50") {
      fireEvent.change(field(), { target: { value: field().value + key } });
      expect(last).toBe(1);
    }
    expect(field().value).toBe("1.50");
    fireEvent.blur(field());
    expect(field().value).toBe("1");
  });

  it("끝의 원과 소수부는 받는다", () => {
    render(<Harness />);
    fireEvent.change(field(), { target: { value: "30,000,000.00원" } });
    expect(last).toBe(30_000_000);
  });
});
