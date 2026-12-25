export type Task = 'ticket' | 'refill' | 'pills';
export const tasks: Task[] = ['ticket', 'refill', 'pills'];
export const taskKeys = { ticket: 'taskTicket', refill: 'taskRefill', pills: 'taskPills' } as const;
export const masteredKeys = { ticket: 'masteredTicket', refill: 'masteredRefill', pills: 'masteredPills' } as const;
export const options = { choices: [3, 5] } as const;

export type Settings = {
  taskTicket: boolean; taskRefill: boolean; taskPills: boolean; voice: boolean; keepSheet: boolean; choices: number;
  masteredTicket: boolean; masteredRefill: boolean; masteredPills: boolean;
};

export const defaultSettings: Settings = { taskTicket: true, taskRefill: true, taskPills: true, voice: false, keepSheet: true, choices: 3,
  masteredTicket: false, masteredRefill: false, masteredPills: false };

export function ValidateSettings(settings: Settings) {
  return (Object.keys(defaultSettings) as (keyof Settings)[]).every(key => typeof settings[key] === typeof defaultSettings[key])
    && (options.choices as readonly number[]).includes(settings.choices)
    && tasks.some(task => settings[taskKeys[task]]);
}
