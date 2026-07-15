import { cleanup,fireEvent,render,screen } from "@testing-library/react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { AdminSourceManager } from "./admin-source-manager";
import { ToastProvider } from "./toast-provider";

vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn()})}));
afterEach(cleanup);

function renderManager(){return render(<ToastProvider><AdminSourceManager sources={[]} proposals={[]}/></ToastProvider>);}

describe("platform admin source configuration",()=>{
  it("activates policy-approved ATS connectors without an exception review",()=>{renderManager();expect(screen.getByLabelText("ATS provider")).toBeVisible();expect(screen.getByRole("button",{name:"Enable built-in connector"})).toBeVisible();expect(screen.queryByLabelText(/Authorization and policy evidence/)).not.toBeInTheDocument();});
  it("exposes bounded JSON field mapping and secret references",()=>{renderManager();fireEvent.change(screen.getByLabelText("Connector type"),{target:{value:"public_api"}});expect(screen.getByLabelText(/^JSON endpoint URL/)).toBeVisible();expect(screen.getByLabelText(/Bearer-token environment variable/)).toBeVisible();expect(screen.getByLabelText("Items array path")).toBeVisible();});
  it("exposes declarative career-page selectors instead of code upload",()=>{renderManager();fireEvent.change(screen.getByLabelText("Connector type"),{target:{value:"career_page"}});expect(screen.getByLabelText(/^Career page URL/)).toBeVisible();expect(screen.getByLabelText("Job item selector")).toBeVisible();expect(screen.queryByText(/upload code/i)).not.toBeInTheDocument();});
});
