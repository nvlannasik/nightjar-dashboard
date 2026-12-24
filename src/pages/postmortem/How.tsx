/** How a draft is made: in Slack, by a person; the agent can write one itself too. */
export const HowMade = () => (
  <>A draft is made in Slack: mention the agent with <code translate="no">@agent postmortem</code> in an incident&apos;s thread.</>
);

// The list of severities that draft by themselves is a setting (and may be empty), so this names none.
export const ByItself = () => <>The agent can also write one by itself when a severe incident is resolved.</>;
