'use client';

import * as React from 'react';

import { FormInput } from '@/components/form/form-input';

type AudienceOption = { id: string; name: string; email?: string };

type AlertAudiencePickerProps = {
  everyone: boolean;
  onEveryoneChange: (value: boolean) => void;
  teams: AudienceOption[];
  roles: AudienceOption[];
  systemRoles: AudienceOption[];
  members: AudienceOption[];
  teamIds: string[];
  roleIds: string[];
  systemRoleIds: string[];
  userIds: string[];
  onToggle: (group: 'team' | 'role' | 'system' | 'user', id: string) => void;
};

export function AlertAudiencePicker({
  everyone,
  onEveryoneChange,
  teams,
  roles,
  systemRoles,
  members,
  teamIds,
  roleIds,
  systemRoleIds,
  userIds,
  onToggle,
}: AlertAudiencePickerProps) {
  const [query, setQuery] = React.useState('');
  const needle = query.trim().toLowerCase();
  const visibleMembers = [...members]
    .sort((a, b) => Number(!userIds.includes(a.id)) - Number(!userIds.includes(b.id)))
    .filter((member) => {
      if (userIds.includes(member.id)) return true;
      if (!needle) return true;
      return `${member.name} ${member.email ?? ''}`.toLowerCase().includes(needle);
    });

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">Who should see it</legend>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={everyone}
          onChange={(event) => onEveryoneChange(event.target.checked)}
        />
        Everyone who is signed in
      </label>
      {everyone ? (
        <p className="text-xs text-muted-foreground">
          Turn this off to send it only to chosen teams, roles, or people. A person sees it if they match any pick.
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-3">
          <CheckList
            title="Teams"
            empty="No teams yet"
            options={teams}
            selected={teamIds}
            onToggle={(id) => onToggle('team', id)}
          />
          <div className="space-y-2 rounded-md border border-border/70 p-2">
            <p className="text-xs font-medium">Roles</p>
            <p className="px-1 text-[11px] font-medium text-muted-foreground">Your roles</p>
            <CheckList
              title=""
              empty="No custom roles yet"
              options={roles}
              selected={roleIds}
              onToggle={(id) => onToggle('role', id)}
              bare
            />
            <p className="px-1 pt-1 text-[11px] font-medium text-muted-foreground">Built-in roles</p>
            <CheckList
              title=""
              empty=""
              options={systemRoles}
              selected={systemRoleIds}
              onToggle={(id) => onToggle('system', id)}
              bare
            />
          </div>
          <div className="space-y-2 rounded-md border border-border/70 p-2">
            <p className="text-xs font-medium">People</p>
            <FormInput
              value={query}
              placeholder="Search name"
              onChange={(event) => setQuery(event.target.value)}
            />
            <CheckList
              title=""
              empty="No matching people"
              options={visibleMembers.slice(0, 80)}
              selected={userIds}
              onToggle={(id) => onToggle('user', id)}
              bare
            />
            {visibleMembers.length > 80 ? (
              <p className="px-1 text-[11px] text-muted-foreground">Search to find someone who is not in this list.</p>
            ) : null}
          </div>
        </div>
      )}
    </fieldset>
  );
}

function CheckList({
  title,
  empty,
  options,
  selected,
  onToggle,
  bare,
}: {
  title: string;
  empty: string;
  options: AudienceOption[];
  selected: string[];
  onToggle: (id: string) => void;
  bare?: boolean;
}) {
  const body = (
    <div className="max-h-48 space-y-1 overflow-y-auto">
      {options.length ? (
        options.map((option) => (
          <label key={option.id} className="flex cursor-pointer items-start gap-2 rounded px-1 py-1 text-sm hover:bg-muted/50">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={selected.includes(option.id)}
              onChange={() => onToggle(option.id)}
            />
            <span className="min-w-0">
              <span className="block truncate">{option.name}</span>
              {option.email ? (
                <span className="block truncate text-[11px] text-muted-foreground">{option.email}</span>
              ) : null}
            </span>
          </label>
        ))
      ) : (
        <p className="px-1 text-xs text-muted-foreground">{empty}</p>
      )}
    </div>
  );
  if (bare) return body;
  return (
    <div className="space-y-2 rounded-md border border-border/70 p-2">
      <p className="text-xs font-medium">{title}</p>
      {body}
    </div>
  );
}
