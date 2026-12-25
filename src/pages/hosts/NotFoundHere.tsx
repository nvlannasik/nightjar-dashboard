import { LinkButton } from "../../ui/button";
import { Perch, Scene } from "../../ui/scene";
import { withNames } from "../../ui/names";

/** A cluster or a host nobody knows: the bird sleeps, and the way back is to the hosts. */
export const NotFoundHere = ({ what, name }: { what: string; name: string }) => (
  <Scene title={withNames(what, [name])} foot={<LinkButton to="/nodes" kind="primary">Back to the hosts</LinkButton>}>
    <Perch units={[]} label="" bird="asleep" />
  </Scene>
);
