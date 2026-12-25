import { useAgentContext } from "../api/queries";
import { Live, Page, PageHead } from "../ui/page";
import { Read, SceneBones } from "../ui/read";
import { Scene } from "../ui/scene";
import { headline } from "./context/budget";
import { Playbooks } from "./context/Playbooks";
import { Rules } from "./context/Rules";
import { Windows } from "./context/Windows";

/** What the agent is given before it reads a single metric, and how much of its window that leaves. */
export function Context() {
  const q = useAgentContext();
  const c = q.data;
  return (
    <>
      <PageHead crumbs={["Context"]} live={c && <Live at={q.dataUpdatedAt} failed={q.isError} />} />
      <Read query={q} what="The context" loading={<SceneBones label="Loading the context" />}>
        {(c) => {
          const h = headline(c);
          return (
            <>
              <Scene title={h.title} lede={h.lede} />
              <Page>
                <Windows c={c} />
                <Playbooks skills={c.skills} max={c.skill_max_chars} />
                <Rules core={c.core} />
              </Page>
            </>
          );
        }}
      </Read>
    </>
  );
}
