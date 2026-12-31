export interface BggSearchName {
  $: {
    type: string;
    value: string;
  };
}

export interface BggSearchItem {
  $: {
    type: string;
    id: string;
  };
  name?: BggSearchName[];
  yearpublished?: Array<{ $: { value: string } }>;
}

export interface BggSearchResult {
  items?: {
    $?: {
      total?: string;
    };
    item?: BggSearchItem[];
  };
}
