export interface BranchNode {
  id: string;
  branch_name: string;
  pr_status: string | null;
  pr_number: number | null;
  pr_title: string;
  pr_url: string | null;
  frozen: boolean;
  is_trunk: boolean;
  is_current: boolean;
  parent: string | null;
  gt_tracked: boolean;
  submodule: string | null;
}

export interface Edge {
  source: string;
  target: string;
}

export interface StackData {
  repo_name: string;
  current_branch: string;
  nodes: BranchNode[];
  edges: Edge[];
}
