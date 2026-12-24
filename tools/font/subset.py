# 裁抖音版要带的中文字体：只留游戏里用到的字。改了文案、多了生字，测试会提醒重新跑：
#   python3 tools/font/subset.py 完整的NotoSansSC-Regular.ttf
# 需要 pip 的 fonttools。完整字体从 Google Fonts 的 Noto Sans SC 下载，许可是 SIL OFL 1.1。
import pathlib
import sys

from fontTools import subset

root = pathlib.Path(__file__).resolve().parents[2]
text = ''.join(p.read_text() for p in sorted((root / 'src').rglob('*.js')))
chars = {ord(c) for c in text if ord(c) > 126} | set(range(32, 127))
options = subset.Options(layout_features=['kern'], name_IDs=['*'], notdef_outline=True, hinting=False)
font = subset.load_font(sys.argv[1], options)
tool = subset.Subsetter(options)
tool.populate(unicodes=chars)
tool.subset(font)
out = root / 'platforms/douyin/fonts/NotoSansSC-Subset.ttf'
subset.save_font(font, str(out), options)
missing = sorted(chars - set(font.getBestCmap()))
print(f'{len(chars) - len(missing)} 个字，{out.stat().st_size // 1024} KB；字体里没有：{"".join(map(chr, missing)) or "无"}')
