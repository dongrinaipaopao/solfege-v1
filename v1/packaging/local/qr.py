#!/usr/bin/env python3
"""极简二维码生成器：字节模式 / 纠错等级 M / 版本 1-10，零第三方依赖。

只服务于一件事——把「手机访问地址」画在终端里，扫一下就能打开。
不是通用二维码库：超过版本 10 的内容返回 None，调用方退回打印纯文字。

对外只有两个函数：
    matrix(text)             -> 布尔矩阵（True 为深色模块）或 None
    render_terminal(matrix)  -> 带 ANSI 颜色的终端字符串（半高方块，近似正方形）
"""

from __future__ import annotations

# 版本 -> (每块纠错码字数, [(块数, 每块数据码字数), ...])，纠错等级 M。
_BLOCKS = {
    1: (10, [(1, 16)]),
    2: (16, [(1, 28)]),
    3: (26, [(1, 44)]),
    4: (18, [(2, 32)]),
    5: (24, [(2, 43)]),
    6: (16, [(4, 27)]),
    7: (18, [(4, 31)]),
    8: (22, [(2, 38), (2, 39)]),
    9: (22, [(3, 36), (2, 37)]),
    10: (26, [(4, 43), (1, 44)]),
}

# 校正图形中心坐标
_ALIGN = {
    1: (),
    2: (6, 18),
    3: (6, 22),
    4: (6, 26),
    5: (6, 30),
    6: (6, 34),
    7: (6, 22, 38),
    8: (6, 24, 42),
    9: (6, 26, 46),
    10: (6, 28, 50),
}

_EXP = [0] * 512
_LOG = [0] * 256


def _init_gf() -> None:
    x = 1
    for i in range(255):
        _EXP[i] = x
        _LOG[x] = i
        x <<= 1
        if x & 0x100:
            x ^= 0x11D
    for i in range(255, 512):
        _EXP[i] = _EXP[i - 255]


_init_gf()


def _mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _EXP[_LOG[a] + _LOG[b]]


def _generator(n: int) -> list[int]:
    """(x - a^0)(x - a^1)...(x - a^(n-1)) 的系数，最高次在前。"""
    poly = [1]
    for i in range(n):
        nxt = [0] * (len(poly) + 1)
        for j, c in enumerate(poly):
            nxt[j] ^= c
            nxt[j + 1] ^= _mul(c, _EXP[i])
        poly = nxt
    return poly


def _ec_bytes(data: list[int], n: int) -> list[int]:
    gen = _generator(n)
    rem = [0] * n
    for byte in data:
        factor = byte ^ rem[0]
        rem = rem[1:] + [0]
        if factor:
            for i in range(n):
                rem[i] ^= _mul(gen[i + 1], factor)
    return rem


def _bch(value: int, poly: int, bits: int) -> int:
    """对 value 补 bits 位 BCH 校验，返回最终整数。"""
    rem = value << bits
    for i in range(rem.bit_length() - 1, bits - 1, -1):
        if (rem >> i) & 1:
            rem ^= poly << (i - bits)
    return (value << bits) | rem


def matrix(text: str) -> list[list[bool]] | None:
    payload = text.encode("utf-8")
    version = 0
    for candidate in range(1, 11):
        capacity = sum(n * ln for n, ln in _BLOCKS[candidate][1]) * 8
        count_bits = 8 if candidate < 10 else 16
        if 4 + count_bits + 8 * len(payload) <= capacity:
            version = candidate
            break
    if not version:
        return None

    bits: list[int] = []

    def put(value: int, width: int) -> None:
        for shift in range(width - 1, -1, -1):
            bits.append((value >> shift) & 1)

    put(0b0100, 4)  # 字节模式
    put(len(payload), 8 if version < 10 else 16)
    for byte in payload:
        put(byte, 8)

    ec_per_block, groups = _BLOCKS[version]
    capacity = sum(n * ln for n, ln in groups) * 8
    bits.extend([0] * min(4, capacity - len(bits)))
    bits.extend([0] * ((8 - len(bits) % 8) % 8))

    data_words: list[int] = []
    for i in range(0, len(bits), 8):
        data_words.append(int("".join(map(str, bits[i : i + 8])), 2))
    pad = [0xEC, 0x11]
    while len(data_words) < capacity // 8:
        data_words.append(pad[len(data_words) % 2])

    blocks: list[list[int]] = []
    offset = 0
    for count, length in groups:
        for _ in range(count):
            blocks.append(data_words[offset : offset + length])
            offset += length
    ec_blocks = [_ec_bytes(block, ec_per_block) for block in blocks]

    final: list[int] = []
    for i in range(max(len(b) for b in blocks)):
        for block in blocks:
            if i < len(block):
                final.append(block[i])
    for i in range(ec_per_block):
        for block in ec_blocks:
            final.append(block[i])

    size = version * 4 + 17
    mod = [[False] * size for _ in range(size)]
    fixed = [[False] * size for _ in range(size)]

    def set_module(row: int, col: int, dark: bool) -> None:
        mod[row][col] = dark
        fixed[row][col] = True

    def finder(row: int, col: int) -> None:
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = row + dr, col + dc
                if not (0 <= r < size and 0 <= c < size):
                    continue
                inside = 0 <= dr <= 6 and 0 <= dc <= 6
                ring = dr in (0, 6) or dc in (0, 6)
                core = 2 <= dr <= 4 and 2 <= dc <= 4
                set_module(r, c, inside and (ring or core))

    finder(0, 0)
    finder(0, size - 7)
    finder(size - 7, 0)

    for i in range(8, size - 8):
        dark = i % 2 == 0
        set_module(6, i, dark)
        set_module(i, 6, dark)

    coords = _ALIGN[version]
    edge = size - 7
    for r in coords:
        for c in coords:
            # 只跳过压住三个定位图形的角，其余（含压住时序线的）都要画。
            if (r, c) in ((6, 6), (6, edge), (edge, 6)):
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    set_module(
                        r + dr,
                        c + dc,
                        max(abs(dr), abs(dc)) != 1,
                    )

    # 预留格式信息区
    for i in range(9):
        if not fixed[8][i]:
            set_module(8, i, False)
        if not fixed[i][8]:
            set_module(i, 8, False)
    for i in range(8):
        set_module(8, size - 1 - i, False)
        set_module(size - 1 - i, 8, False)
    set_module(size - 8, 8, True)  # 固定深色模块

    if version >= 7:
        info = _bch(version, 0x1F25, 12)
        for i in range(18):
            dark = (info >> i) & 1 == 1
            set_module(size - 11 + i % 3, i // 3, dark)
            set_module(i // 3, size - 11 + i % 3, dark)

    # 数据填充：从右下角开始蛇形，跳过第 6 列与功能区
    index = 0
    upward = True
    col = size - 1
    while col > 0:
        if col == 6:
            col -= 1
            continue
        rows = range(size - 1, -1, -1) if upward else range(size)
        for row in rows:
            for dc in (0, 1):
                c = col - dc
                if fixed[row][c]:
                    continue
                dark = False
                if index < len(final) * 8:
                    dark = (final[index >> 3] >> (7 - (index & 7))) & 1 == 1
                mod[row][c] = dark
                index += 1
        upward = not upward
        col -= 2

    best: list[list[bool]] | None = None
    best_score = -1
    for mask in range(8):
        trial = [row[:] for row in mod]
        for r in range(size):
            for c in range(size):
                if not fixed[r][c] and _mask(mask, r, c):
                    trial[r][c] = not trial[r][c]
        _draw_format(trial, size, mask)
        score = _penalty(trial)
        if best_score < 0 or score < best_score:
            best, best_score = trial, score
    return best


def _mask(mask: int, r: int, c: int) -> bool:
    if mask == 0:
        return (r + c) % 2 == 0
    if mask == 1:
        return r % 2 == 0
    if mask == 2:
        return c % 3 == 0
    if mask == 3:
        return (r + c) % 3 == 0
    if mask == 4:
        return (r // 2 + c // 3) % 2 == 0
    if mask == 5:
        return (r * c) % 2 + (r * c) % 3 == 0
    if mask == 6:
        return ((r * c) % 2 + (r * c) % 3) % 2 == 0
    return ((r + c) % 2 + (r * c) % 3) % 2 == 0


def _draw_format(mat: list[list[bool]], size: int, mask: int) -> None:
    info = _bch(mask, 0x537, 10) ^ 0x5412  # 纠错等级 M 对应数据位 00
    for i in range(15):
        dark = (info >> i) & 1 == 1
        if i < 6:
            row = i
        elif i < 8:
            row = i + 1
        else:
            row = size - 15 + i
        mat[row][8] = dark

        if i < 8:
            col = size - 1 - i
        elif i == 8:
            col = 7
        else:
            col = 15 - i
        mat[8][col] = dark


def _penalty(mat: list[list[bool]]) -> int:
    size = len(mat)
    score = 0
    for line in list(mat) + [list(col) for col in zip(*mat)]:
        run = 1
        for i in range(1, size):
            if line[i] == line[i - 1]:
                run += 1
            else:
                if run >= 5:
                    score += 3 + run - 5
                run = 1
        if run >= 5:
            score += 3 + run - 5
    for r in range(size - 1):
        for c in range(size - 1):
            if mat[r][c] == mat[r][c + 1] == mat[r + 1][c] == mat[r + 1][c + 1]:
                score += 3
    pattern_a = [True, False, True, True, True, False, True, False, False, False, False]
    pattern_b = pattern_a[::-1]
    for line in list(mat) + [list(col) for col in zip(*mat)]:
        for i in range(size - 10):
            window = line[i : i + 11]
            if window == pattern_a or window == pattern_b:
                score += 40
    dark = sum(sum(row) for row in mat)
    ratio = dark * 100 // (size * size)
    score += 10 * (abs(ratio - 50) // 5)
    return score


def render_terminal(mat: list[list[bool]], quiet: int = 4) -> str:
    """用半高方块把二维码画出来：强制黑白，深浅色终端都能扫。"""
    size = len(mat)
    span = size + quiet * 2

    def dark(row: int, col: int) -> bool:
        r, c = row - quiet, col - quiet
        if 0 <= r < size and 0 <= c < size:
            return mat[r][c]
        return False

    lines = []
    for row in range(0, span, 2):
        parts = []
        current = None
        for col in range(span):
            top = dark(row, col)
            bottom = row + 1 < span and dark(row + 1, col)
            code = f"{30 if top else 37};{40 if bottom else 47}"
            if code != current:
                parts.append(f"\x1b[{code}m")
                current = code
            parts.append("▀")
        parts.append("\x1b[0m")
        lines.append("".join(parts))
    return "\n".join(lines)
