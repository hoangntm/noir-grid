export const helpText = `Usage: noir-grid [global options] <command> [options]

Commands
  init             Detect project settings and write noir-grid.json
    --framework react|angular  --components <dir>  --css <file>  --force
  add <items...>   Install registry items into the project
    --overwrite  --path <dir>  --dry-run  --no-install
  diff [item]      Compare installed files against the registry
    --exit-code
  list             List registry items and installation status
    --framework react|angular

Global options
  --cwd <dir>       Project directory
  --registry <base> Registry URL or local directory
  -y, --yes         Use the default answer to prompts
  --silent          Suppress output except errors
  --json            Output JSON for list, diff, and add --dry-run
  -h, --help        Show this help
  -v, --version     Show the installed version`;
