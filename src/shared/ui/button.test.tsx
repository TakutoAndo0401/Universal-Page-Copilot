import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "./button";

describe("Button", () => {
	it("uses a pointer cursor while preserving the disabled cursor state", () => {
		render(<Button disabled>Analyze</Button>);

		const button = screen.getByRole("button", { name: "Analyze" });

		expect(button).toHaveClass("cursor-pointer");
		expect(button).toHaveClass("disabled:cursor-not-allowed");
	});
});
