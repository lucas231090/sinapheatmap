import React from "react";
import { render, screen } from "@testing-library/react";
import NCreateWizardStepper from "@/pages/researcher/NCreatePage/components/NCreateWizardStepper";

describe("NCreateWizardStepper", () => {
  it("renders 3 steps in a 3-column grid without empty 4th slot", () => {
    const { container } = render(
      <NCreateWizardStepper activeStep={2} labels={["Um", "Dois", "Tres"]} />,
    );

    expect(screen.getByText(/um/i)).toBeInTheDocument();
    expect(screen.getByText(/dois/i)).toBeInTheDocument();
    expect(screen.getByText(/tres/i)).toBeInTheDocument();
    expect(container.firstChild.className).toContain("sm:grid-cols-3");
    expect(container.firstChild.className).not.toContain("xl:grid-cols-4");
  });
});
