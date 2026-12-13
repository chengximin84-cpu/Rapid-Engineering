/** What is on a phone's screen that the back button can step back from, nearest first. */
export interface PhoneBackPlace {
  /** The automations calendar, which covers the list and the menu button. */
  calendar: boolean;
  drawerOpen: boolean;
  panelOpen: boolean;
  /** A file or app preview covers the chat; it has its own store, apart from the side panels, and closes with them. */
  preview: boolean;
  /** Steps the bot list keeps: the open list, and a screen reached from it. */
  drawerSteps: number;
}

export type PhoneBackStep = "calendar" | "drawer" | "panels";

export function phoneBackSteps(place: PhoneBackPlace): number {
  return (place.calendar ? 1 : 0) + (place.panelOpen || place.preview ? 1 : 0) + place.drawerSteps;
}

/** One back press: the calendar goes back to the automations list, then the open list closes, then the side panels. */
export function phoneBackStep(place: PhoneBackPlace): PhoneBackStep {
  if (place.calendar) return "calendar";
  if (place.drawerOpen) return "drawer";
  if (place.panelOpen || place.preview) return "panels";
  return "drawer";
}
