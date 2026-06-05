import { execSync } from 'child_process';
import path from 'path';
import { BranchNode, Edge, StackData } from './types';

function run(cmd: string, cwd: string): string {
  return execSync(cmd, { encoding: 'utf8', cwd }).trim();
}

function parseRepoName(remoteUrl: string): string {
  const sshMatch = remoteUrl.match(/[^:]+:([^/]+\/[^/]+?)(?:\.git)?$/);
  if (sshMatch) return sshMatch[1];
  const httpsMatch = remoteUrl.match(/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/);
  if (httpsMatch) return httpsMatch[1];
  const parts = remoteUrl.replace(/\.git$/, '').split(/[/:]/).filter(Boolean);
  return parts.slice(-2).join('/');
}

function detectSubmodules(cwd: string): string[] {
  try {
    const out = run('git submodule status --recursive', cwd);
    return out
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const m = line.match(/^[-+ U]?[0-9a-f]+ (\S+)/);
        return m ? m[1] : null;
      })
      .filter((s): s is string => s !== null);
  } catch {
    return [];
  }
}

function collectBranchData(cwd: string): StackData {
  const branches = run("git branch --format='%(refname:short)'", cwd)
    .split('\n')
    .map((b) => b.trim())
    .filter(Boolean);

  const currentBranch = run('git branch --show-current', cwd);

  let repoName = 'unknown/repo';
  try {
    repoName = parseRepoName(run('git remote get-url origin', cwd));
  } catch {}

  const trunk = branches.includes('main')
    ? 'main'
    : branches.includes('master')
      ? 'master'
      : branches[0];

  const branchInfo: Record<string, BranchNode> = {};

  for (const branch of branches) {
    if (branch === trunk) {
      branchInfo[branch] = {
        id: branch,
        branch_name: branch,
        pr_status: null,
        pr_number: null,
        pr_title: branch,
        pr_url: null,
        frozen: false,
        is_trunk: true,
        is_current: branch === currentBranch,
        parent: null,
        gt_tracked: false,
        submodule: null,
      };
      continue;
    }

    let parent = trunk;
    let pr_number: number | null = null;
    let pr_status: string | null = null;
    let pr_title = branch;
    let pr_url: string | null = null;
    let frozen = false;
    let gt_tracked = false;

    try {
      const output = execSync(
        `gt branch info --branch ${branch} --no-interactive`,
        { encoding: 'utf8', cwd, stdio: ['pipe', 'pipe', 'pipe'] },
      ).trim();
      const lines = output.split('\n');

      if (lines[0] && lines[0].includes('(frozen)')) frozen = true;

      for (const line of lines) {
        const trimmed = line.trim();

        if (trimmed.startsWith('Parent:')) {
          const p = trimmed.replace('Parent:', '').trim();
          if (p && branches.includes(p)) {
            parent = p;
            gt_tracked = true;
          }
          continue;
        }

        const prMatch = trimmed.match(/PR #(\d+) \(([^)]+)\) (.*)/);
        if (prMatch) {
          pr_number = parseInt(prMatch[1], 10);
          pr_status = prMatch[2].toLowerCase();
          pr_title = prMatch[3].trim();
          gt_tracked = true;
          continue;
        }

        if (trimmed.startsWith('https://') && !pr_url) {
          pr_url = trimmed;
        }
      }
    } catch {}

    branchInfo[branch] = {
      id: branch,
      branch_name: branch,
      pr_status,
      pr_number,
      pr_title,
      pr_url,
      frozen,
      is_trunk: false,
      is_current: branch === currentBranch,
      parent,
      gt_tracked,
      submodule: null,
    };
  }

  const nodes = Object.values(branchInfo);
  const edges: Edge[] = nodes
    .filter((n) => !n.is_trunk && n.parent && branchInfo[n.parent])
    .map((n) => ({ source: n.parent!, target: n.id }));

  return { repo_name: repoName, current_branch: currentBranch, nodes, edges };
}

export function collectStacks(cwd: string): StackData {
  const root = collectBranchData(cwd);
  const submodulePaths = detectSubmodules(cwd);

  const allNodes = root.nodes;
  const allEdges = root.edges;

  for (const subPath of submodulePaths) {
    const subCwd = path.join(cwd, subPath);
    try {
      const sub = collectBranchData(subCwd);

      const hasGt = sub.nodes.some((n) => !n.is_trunk && n.gt_tracked);
      if (!hasGt) continue;

      const prefix = `sub:${subPath}:`;
      for (const node of sub.nodes) {
        allNodes.push({
          ...node,
          id: prefix + node.id,
          parent: node.parent ? prefix + node.parent : null,
          submodule: subPath,
          is_current: false,
        });
      }
      for (const edge of sub.edges) {
        allEdges.push({
          source: prefix + edge.source,
          target: prefix + edge.target,
        });
      }
    } catch {}
  }

  return {
    repo_name: root.repo_name,
    current_branch: root.current_branch,
    nodes: allNodes,
    edges: allEdges,
  };
}
