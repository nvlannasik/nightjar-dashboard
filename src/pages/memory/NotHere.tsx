import { LinkButton } from "../../ui/button";
import { Perch, Scene } from "../../ui/scene";

/** An address that names nothing the agent could hold: the bird sleeps, and the way back is to the list. */
export const NotHere = ({ title, back }: { title: string; back: { to: string; label: string } }) => (
  <Scene title={title} foot={<LinkButton to={back.to} kind="primary">{back.label}</LinkButton>}>
    <Perch units={[]} label="" bird="asleep" />
  </Scene>
);
