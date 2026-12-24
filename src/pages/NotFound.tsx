import { LinkButton } from "../ui/button";
import { PageHead } from "../ui/page";
import { Perch, Scene } from "../ui/scene";

export function NotFound() {
  return (
    <>
      <PageHead crumbs={["Not found"]} />
      <Scene title="There is no page at this address." foot={<LinkButton to="/" kind="primary">Back to the overview</LinkButton>}>
        <Perch units={[]} label="" bird="asleep" />
      </Scene>
    </>
  );
}
