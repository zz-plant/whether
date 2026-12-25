# Whether Operating Policy Check (GitHub Action)

Lint pull requests, Terraform capacity reservations, vendor contracts, or hiring RFCs against [Whether](https://whether.work)'s live macro operating regime and bounded pause/reversal rules.

## Example workflow

```yaml
name: Operating Policy Check

on:
  pull_request:
    types: [opened, edited, synchronize]

permissions:
  pull-requests: write

jobs:
  whether-check:
    runs-on: ubuntu-latest
    steps:
      - uses: zz-plant/whether/.github/actions/whether-check@main
        with:
          proposal: ${{ github.event.pull_request.title }}
          comment_on_pr: "true"
          fail_on_dangerous: "false"
```

## Outputs
- `verdict`: `SAFE`, `RISKY`, `DANGEROUS`, or `not_graded`
- `headline`: One-line bounded operating guidance for the current reading
